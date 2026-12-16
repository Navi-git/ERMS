from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth, TruncWeek
from django.utils import timezone

from apps.accounts.models import User
from apps.applications.models import Application, ApplicationStageProgress, ApplicationStatus
from apps.billing.models import (
    CompanySubscription,
    Payment,
    PaymentStatus,
    SubscriptionBillingPeriod,
    SubscriptionStatus,
    TransactionType,
)
from apps.candidates.models import CandidateProfile
from apps.companies.models import Company, CompanyVerificationStatus
from apps.interviews.models import Interview, InterviewStatus
from apps.jobs.models import Job, JobStatus, Report, ReportStatus, StageType, ViewEvent
from apps.moderation.models import HelpQuestion, HelpQuestionStatus
from apps.notifications.models import Notification
from apps.offers.models import Offer, OfferStatus
from shared.constants.roles import Role
from shared.exceptions.api import ApiError
from shared.storage import resolve_public_file_url


def _get_recruiter_company(user) -> Company:
    company = Company.objects.filter(admin_user=user).first()
    if not company:
        raise ApiError(
            code="company_not_found",
            message="No company associated with this recruiter account.",
            status_code=404,
        )
    return company


def _parse_range(range_key: str = "30d", start_str: str = None, end_str: str = None):
    now = timezone.now()
    if range_key == "custom" and start_str and end_str:
        try:
            start_d = date.fromisoformat(start_str)
            end_d = date.fromisoformat(end_str)
            if end_d < start_d:
                start_d, end_d = end_d, start_d
            tz = timezone.get_current_timezone()
            start_dt = timezone.make_aware(datetime.combine(start_d, time.min), tz)
            end_dt = timezone.make_aware(datetime.combine(end_d, time.max), tz)
            span = end_dt - start_dt
            prev_end = start_dt - timedelta(microseconds=1)
            prev_start = prev_end - span
            return start_dt, end_dt, prev_start, prev_end, "custom"
        except ValueError:
            pass

    days_map = {"7d": 7, "30d": 30, "90d": 90}
    days = days_map.get((range_key or "30d").lower(), 30)
    end_dt = now
    start_dt = now - timedelta(days=days)
    prev_end = start_dt
    prev_start = prev_end - timedelta(days=days)
    return start_dt, end_dt, prev_start, prev_end, f"{days}d"


def _month_windows(now=None):
    now = now or timezone.now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    prev_month_end = month_start - timedelta(microseconds=1)
    prev_month_start = prev_month_end.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return month_start, now, prev_month_start, prev_month_end


def _pct_delta(current: float, previous: float) -> float:
    if not previous:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / previous) * 100.0, 1)


def _bucket_application(app: Application) -> str:
    """Maps an application into one of 5 funnel buckets without mutating workflows."""
    # Check active/latest stage progress first
    stage_type = None
    progresses = list(app.stage_progresses.all())
    if progresses:
        active = [p for p in progresses if p.completed_at is None]
        latest = active[-1] if active else progresses[-1]
        stage_type = latest.job_stage.stage_type if latest.job_stage else None

    if stage_type in (
        StageType.APPLIED,
        StageType.SCREENING,
        StageType.INTERVIEW,
        StageType.OFFER,
        StageType.HIRED,
    ):
        return "screened" if stage_type == StageType.SCREENING else stage_type

    status = app.application_status
    if status == ApplicationStatus.ACCEPTED:
        return "hired"
    if status == ApplicationStatus.OFFER_SENT:
        return "offer"
    if status == ApplicationStatus.INTERVIEW_SCHEDULED:
        return "interview"
    if status in (ApplicationStatus.REVIEWING, ApplicationStatus.SHORTLISTED):
        return "screened"
    return "applied"


def _compute_funnel_counts(qs) -> dict:
    """Counts applications by current stage/status AND cumulative progression."""
    counts = {"applied": 0, "screened": 0, "interview": 0, "offer": 0, "hired": 0}
    apps = qs.prefetch_related("stage_progresses__job_stage").only("id", "application_status")
    for app in apps:
        bucket = _bucket_application(app)
        counts[bucket] += 1
    return counts


def _avg_time_to_hire_days(qs) -> float:
    hired_qs = qs.filter(hired_at__isnull=False)
    agg = hired_qs.aggregate(
        avg_dur=Avg(ExpressionWrapper(F("hired_at") - F("applied_at"), output_field=DurationField()))
    )
    avg_dur = agg.get("avg_dur")
    if not avg_dur:
        return 0.0
    return round(avg_dur.total_seconds() / 86400.0, 1)


def _cached(key: str, ttl_seconds: int, builder):
    data = cache.get(key)
    if data is not None:
        return data
    data = builder()
    cache.set(key, data, ttl_seconds)
    return data


def _compute_mrr() -> Decimal:
    active_subs = CompanySubscription.objects.filter(
        status=SubscriptionStatus.ACTIVE
    ).select_related("plan")
    mrr = Decimal("0.00")
    for sub in active_subs:
        if sub.billing_period == SubscriptionBillingPeriod.ANNUAL:
            mrr += (sub.plan.annual_price or Decimal("0")) / Decimal("12")
        else:
            mrr += sub.plan.monthly_price or Decimal("0")
    return mrr.quantize(Decimal("0.01"))


# ---------------------------------------------------------------------------
# 1. Candidate Dashboard
# ---------------------------------------------------------------------------
def get_candidate_dashboard(user) -> dict:
    def _build():
        now = timezone.now()
        week_ago = now - timedelta(days=7)
        month_start, _, prev_month_start, prev_month_end = _month_windows(now)

        profile = CandidateProfile.objects.filter(user=user).prefetch_related("skills").first()
        if not profile:
            return {
                "kpis": {
                    "total_applied": 0,
                    "applied_this_week": 0,
                    "interviewing": 0,
                    "interviews_scheduled": 0,
                    "shortlisted": 0,
                    "shortlisted_companies": 0,
                    "profile_views": 0,
                    "profile_views_delta_pct": 0.0,
                },
                "recent_applications": [],
                "weekly_activity": [],
                "recommended_jobs": [],
            }

        apps_qs = Application.objects.filter(candidate=profile)
        total_applied = apps_qs.count()
        applied_this_week = apps_qs.filter(applied_at__gte=week_ago).count()
        interviewing = apps_qs.filter(application_status=ApplicationStatus.INTERVIEW_SCHEDULED).count()
        interviews_scheduled = Interview.objects.filter(
            application__candidate=profile,
            interview_status=InterviewStatus.SCHEDULED,
            scheduled_at__gte=now,
        ).count()
        shortlisted_qs = apps_qs.filter(application_status=ApplicationStatus.SHORTLISTED)
        shortlisted = shortlisted_qs.count()
        shortlisted_companies = shortlisted_qs.values("job__company_id").distinct().count()

        views_total = ViewEvent.objects.filter(entity_type="profile", entity_id=profile.id).count()
        views_this_month = ViewEvent.objects.filter(
            entity_type="profile", entity_id=profile.id, viewed_at__gte=month_start
        ).count()
        views_last_month = ViewEvent.objects.filter(
            entity_type="profile",
            entity_id=profile.id,
            viewed_at__gte=prev_month_start,
            viewed_at__lte=prev_month_end,
        ).count()

        recent_apps = []
        for app in (
            apps_qs.select_related("job", "job__company", "job__work_mode")
            .order_by("-applied_at")[:5]
        ):
            recent_apps.append(
                {
                    "id": app.id,
                    "job_id": app.job_id,
                    "job_title": app.job.job_title,
                    "company_name": app.job.company.name,
                    "company_logo_url": resolve_public_file_url(app.job.company.logo_url),
                    "location": app.job.location,
                    "work_mode": app.job.work_mode.value if app.job.work_mode else None,
                    "application_status": app.application_status,
                    "applied_at": app.applied_at.isoformat(),
                }
            )

        # 6-week application activity
        six_weeks_start = (now - timedelta(days=42)).replace(hour=0, minute=0, second=0, microsecond=0)
        weekly_map = {i: 0 for i in range(6)}
        for app_dt in apps_qs.filter(applied_at__gte=six_weeks_start).values_list("applied_at", flat=True):
            idx = min(5, max(0, (app_dt - six_weeks_start).days // 7))
            weekly_map[idx] += 1
        weekly_activity = [{"label": f"W{i + 1}", "count": weekly_map[i]} for i in range(6)]

        # Recommended jobs by skill overlap
        cand_skill_ids = set(profile.skills.values_list("skill_id", flat=True))
        applied_job_ids = set(apps_qs.values_list("job_id", flat=True))
        candidate_jobs = (
            Job.objects.filter(job_status=JobStatus.PUBLISHED)
            .exclude(id__in=applied_job_ids)
            .select_related("company", "work_mode")
            .prefetch_related("skills")
            .order_by("-published_at")[:50]
        )
        scored = []
        for job in candidate_jobs:
            job_skill_ids = {js.skill_id for js in job.skills.all()}
            if job_skill_ids and cand_skill_ids:
                overlap = len(job_skill_ids & cand_skill_ids)
                match_pct = round((overlap / len(job_skill_ids)) * 100)
            else:
                match_pct = 0
            scored.append((match_pct, job.published_at or job.created_at, job))

        scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
        recommended_jobs = []
        for match_pct, _, job in scored[:4]:
            recommended_jobs.append(
                {
                    "id": job.id,
                    "job_title": job.job_title,
                    "company_name": job.company.name,
                    "location": job.location,
                    "work_mode": job.work_mode.value if job.work_mode else None,
                    "employment_type": job.employment_type,
                    "salary_min": job.salary_min,
                    "salary_max": job.salary_max,
                    "currency": job.salary_currency,
                    "match_percentage": match_pct,
                }
            )

        return {
            "kpis": {
                "total_applied": total_applied,
                "applied_this_week": applied_this_week,
                "interviewing": interviewing,
                "interviews_scheduled": interviews_scheduled,
                "shortlisted": shortlisted,
                "shortlisted_companies": shortlisted_companies,
                "profile_views": views_total,
                "profile_views_delta_pct": _pct_delta(views_this_month, views_last_month),
            },
            "recent_applications": recent_apps,
            "weekly_activity": weekly_activity,
            "recommended_jobs": recommended_jobs,
        }

    return _cached(f"analytics:candidate:dashboard:{user.id}", 120, _build)


# ---------------------------------------------------------------------------
# 2. Company / Recruiter Dashboard
# ---------------------------------------------------------------------------
def get_company_dashboard(user) -> dict:
    company = _get_recruiter_company(user)

    def _build():
        now = timezone.now()
        month_start, _, prev_month_start, prev_month_end = _month_windows(now)

        jobs_qs = Job.objects.filter(company=company)
        apps_qs = Application.objects.filter(job__company=company)
        interviews_qs = Interview.objects.filter(job__company=company)

        active_jobs = jobs_qs.filter(job_status=JobStatus.PUBLISHED).count()
        active_jobs_this_m = jobs_qs.filter(job_status=JobStatus.PUBLISHED, published_at__gte=month_start).count()
        active_jobs_last_m = jobs_qs.filter(
            job_status=JobStatus.PUBLISHED, published_at__gte=prev_month_start, published_at__lte=prev_month_end
        ).count()

        total_apps = apps_qs.count()
        apps_this_m = apps_qs.filter(applied_at__gte=month_start).count()
        apps_last_m = apps_qs.filter(applied_at__gte=prev_month_start, applied_at__lte=prev_month_end).count()

        interviews_scheduled = interviews_qs.filter(interview_status=InterviewStatus.SCHEDULED).count()
        int_this_m = interviews_qs.filter(created_at__gte=month_start).count()
        int_last_m = interviews_qs.filter(created_at__gte=prev_month_start, created_at__lte=prev_month_end).count()

        avg_tth = _avg_time_to_hire_days(apps_qs)
        avg_tth_prev = _avg_time_to_hire_days(
            apps_qs.filter(hired_at__gte=prev_month_start, hired_at__lte=prev_month_end)
        )
        tth_delta = round(avg_tth - avg_tth_prev, 1) if avg_tth_prev else 0.0

        funnel = _compute_funnel_counts(apps_qs)

        # Active job roles table with unreviewed counts
        roles = []
        role_qs = (
            jobs_qs.select_related("department")
            .annotate(
                applicants_count=Count("applications"),
                new_applicants_count=Count(
                    "applications",
                    filter=Q(
                        applications__reviewed_at__isnull=True,
                        applications__application_status=ApplicationStatus.APPLIED,
                    ),
                ),
            )
            .order_by("-updated_at")[:5]
        )
        for job in role_qs:
            roles.append(
                {
                    "id": job.id,
                    "job_title": job.job_title,
                    "department": job.department.value if job.department else "General",
                    "location": job.location,
                    "job_status": job.job_status,
                    "applicants_count": job.applicants_count,
                    "new_applicants_count": job.new_applicants_count,
                }
            )

        # Recent activity from company recruiter's notifications
        recent_activity = [
            {
                "id": n["id"],
                "type": n["notification_type"],
                "title": n["title"],
                "message": n["message"],
                "link_url": None,
                "created_at": n["created_at"].isoformat(),
            }
            for n in (
                Notification.objects.filter(user=user)
                .order_by("-created_at")
                .values("id", "notification_type", "title", "message", "created_at")[:5]
            )
        ]

        return {
            "kpis": {
                "active_jobs": active_jobs,
                "active_jobs_delta_pct": _pct_delta(active_jobs_this_m, active_jobs_last_m),
                "total_applications": total_apps,
                "total_applications_delta_pct": _pct_delta(apps_this_m, apps_last_m),
                "interviews_scheduled": interviews_scheduled,
                "interviews_delta_pct": _pct_delta(int_this_m, int_last_m),
                "avg_time_to_hire_days": avg_tth,
                "avg_time_to_hire_delta_days": tth_delta,
            },
            "funnel": funnel,
            "active_job_roles": roles,
            "recent_activity": recent_activity,
        }

    return _cached(f"analytics:company:dashboard:{company.id}", 120, _build)


# ---------------------------------------------------------------------------
# 3. Company Hiring Timeline
# ---------------------------------------------------------------------------
def get_company_timeline(
    user,
    date_str: str = None,
    feed_page: int = 1,
    feed_page_size: int = 6,
) -> dict:
    company = _get_recruiter_company(user)
    now = timezone.now()
    tz = timezone.get_current_timezone()

    try:
        selected_date = date.fromisoformat(date_str) if date_str else timezone.localdate(now)
    except ValueError:
        selected_date = timezone.localdate(now)

    day_start = timezone.make_aware(datetime.combine(selected_date, time.min), tz)
    day_end = timezone.make_aware(datetime.combine(selected_date, time.max), tz)

    interviews_qs = Interview.objects.filter(job__company=company).select_related(
        "application__candidate__user", "job", "job_stage"
    )

    todays_interviews = [
        {
            "id": iv.id,
            "application_id": iv.application_id,
            "candidate_name": iv.application.candidate.user.full_name,
            "job_title": iv.job.job_title,
            "round_name": iv.job_stage.name if iv.job_stage else iv.get_interview_type_display(),
            "interview_type": iv.interview_type,
            "interview_status": iv.interview_status,
            "scheduled_at": iv.scheduled_at.isoformat(),
            "duration_minutes": iv.duration_minutes,
            "feedback_submitted": iv.feedback_submitted,
            "meeting_link": iv.meeting_link,
        }
        for iv in interviews_qs.filter(scheduled_at__gte=day_start, scheduled_at__lte=day_end).order_by("scheduled_at")
    ]

    # Overdue work
    pending_feedback = [
        {
            "id": iv.id,
            "application_id": iv.application_id,
            "candidate_name": iv.application.candidate.user.full_name,
            "job_title": iv.job.job_title,
            "round_name": iv.job_stage.name if iv.job_stage else iv.get_interview_type_display(),
            "scheduled_at": iv.scheduled_at.isoformat(),
        }
        for iv in interviews_qs.filter(
            scheduled_at__lt=now,
            feedback_submitted=False,
        )
        .exclude(interview_status=InterviewStatus.CANCELLED)
        .order_by("scheduled_at")[:15]
    ]

    unmarked_interviews = [
        {
            "id": iv.id,
            "application_id": iv.application_id,
            "candidate_name": iv.application.candidate.user.full_name,
            "job_title": iv.job.job_title,
            "round_name": iv.job_stage.name if iv.job_stage else iv.get_interview_type_display(),
            "scheduled_at": iv.scheduled_at.isoformat(),
        }
        for iv in interviews_qs.filter(
            scheduled_at__lt=now - timedelta(hours=1),
            interview_status=InterviewStatus.SCHEDULED,
        ).order_by("scheduled_at")[:15]
    ]

    unreviewed_cutoff = now - timedelta(hours=48)
    unreviewed_apps = [
        {
            "id": app.id,
            "candidate_name": app.candidate.user.full_name,
            "job_id": app.job_id,
            "job_title": app.job.job_title,
            "applied_at": app.applied_at.isoformat(),
        }
        for app in Application.objects.filter(
            job__company=company,
            reviewed_at__isnull=True,
            application_status=ApplicationStatus.APPLIED,
            applied_at__lt=unreviewed_cutoff,
        )
        .select_related("candidate__user", "job")
        .order_by("applied_at")[:15]
    ]

    # Chronological hiring activity feed (stage moves & offers), paginated to fetch only needed rows/columns
    page_size = max(1, min(int(feed_page_size or 6), 20))
    page = max(1, int(feed_page or 1))

    sp_qs = ApplicationStageProgress.objects.filter(application__job__company=company)
    off_qs = Offer.objects.filter(application__job__company=company)
    total_count = sp_qs.count() + off_qs.count()
    total_pages = max(1, (total_count + page_size - 1) // page_size)
    if page > total_pages:
        page = total_pages
    offset = (page - 1) * page_size
    fetch_limit = offset + page_size

    feed = []
    for sp in (
        sp_qs.order_by("-started_at")
        .values(
            "application_id",
            "started_at",
            "job_stage__name",
            "application__candidate__user__full_name",
            "application__job__job_title",
        )[:fetch_limit]
    ):
        feed.append(
            {
                "kind": "stage_move",
                "title": f"{sp['application__candidate__user__full_name']} moved to {sp['job_stage__name']}",
                "subtitle": sp["application__job__job_title"],
                "timestamp": sp["started_at"].isoformat(),
                "application_id": sp["application_id"],
            }
        )

    for off in (
        off_qs.order_by("-created_at")
        .values(
            "application_id",
            "status",
            "responded_at",
            "sent_at",
            "created_at",
            "application__candidate__user__full_name",
            "application__job__job_title",
        )[:fetch_limit]
    ):
        ts = off["responded_at"] or off["sent_at"] or off["created_at"]
        feed.append(
            {
                "kind": "offer",
                "title": f"Offer ({off['status']}) for {off['application__candidate__user__full_name']}",
                "subtitle": off["application__job__job_title"],
                "timestamp": ts.isoformat(),
                "application_id": off["application_id"],
            }
        )

    feed.sort(key=lambda item: item["timestamp"], reverse=True)
    paginated_feed = feed[offset : offset + page_size]

    return {
        "selected_date": selected_date.isoformat(),
        "todays_interviews": todays_interviews,
        "overdue_work": {
            "pending_feedback": pending_feedback,
            "unmarked_interviews": unmarked_interviews,
            "unreviewed_applications": unreviewed_apps,
        },
        "chronological_feed": paginated_feed,
        "chronological_feed_pagination": {
            "page": page,
            "page_size": page_size,
            "total_count": total_count,
            "total_pages": total_pages,
            "has_next": page < total_pages,
            "has_prev": page > 1,
        },
    }


# ---------------------------------------------------------------------------
# 4. Company / Recruitment Analytics
# ---------------------------------------------------------------------------
def get_company_analytics(
    user, range_key: str = "30d", start_str: str = None, end_str: str = None, department_id: int = None
) -> dict:
    company = _get_recruiter_company(user)
    start_dt, end_dt, prev_start, prev_end, normalized_range = _parse_range(range_key, start_str, end_str)
    cache_key = f"analytics:company:full:{company.id}:{normalized_range}:{start_str}:{end_str}:{department_id or 'all'}"

    def _build():
        jobs_qs = Job.objects.filter(company=company)
        apps_qs = Application.objects.filter(job__company=company)
        offers_qs = Offer.objects.filter(application__job__company=company)

        if department_id:
            jobs_qs = jobs_qs.filter(department_id=department_id)
            apps_qs = apps_qs.filter(job__department_id=department_id)
            offers_qs = offers_qs.filter(application__job__department_id=department_id)

        apps_curr = apps_qs.filter(applied_at__gte=start_dt, applied_at__lte=end_dt)
        apps_prev = apps_qs.filter(applied_at__gte=prev_start, applied_at__lte=prev_end)

        curr_count = apps_curr.count()
        prev_count = apps_prev.count()

        avg_tth = _avg_time_to_hire_days(apps_curr)
        prev_tth = _avg_time_to_hire_days(apps_prev)

        # Offer acceptance rate
        offers_in_range = offers_qs.filter(created_at__gte=start_dt, created_at__lte=end_dt)
        extended = offers_in_range.exclude(status=OfferStatus.DRAFT).count()
        accepted = offers_in_range.filter(status=OfferStatus.ACCEPTED).count()
        declined = offers_in_range.filter(status=OfferStatus.DECLINED).count()
        acceptance_rate = round((accepted / extended) * 100.0, 1) if extended else 0.0

        active_postings = jobs_qs.filter(job_status=JobStatus.PUBLISHED).count()
        draft_postings = jobs_qs.filter(job_status=JobStatus.DRAFT).count()

        # Inbound velocity series (daily)
        daily_rows = (
            apps_curr.annotate(day=TruncDate("applied_at"))
            .values("day")
            .annotate(
                applications=Count("id"),
                screened=Count("id", filter=Q(reviewed_at__isnull=False)),
            )
            .order_by("day")
        )
        inbound_velocity = [
            {
                "date": r["day"].isoformat(),
                "applications": r["applications"],
                "screened": r["screened"],
            }
            for r in daily_rows
            if r["day"]
        ]

        # Pipeline conversion funnel
        funnel_counts = _compute_funnel_counts(apps_curr)
        ordered_steps = [
            ("applied", "Applied"),
            ("screened", "Screened"),
            ("interview", "Interview"),
            ("offer", "Offer"),
            ("hired", "Hired"),
        ]
        total_funnel = sum(funnel_counts.values())
        pipeline_conversion = []
        steepest_drop = None
        prev_step_val = None
        for idx, (key, label) in enumerate(ordered_steps):
            val = funnel_counts[key]
            pct_of_total = round((val / total_funnel) * 100.0, 1) if total_funnel else 0.0
            drop_pct = None
            if idx > 0 and prev_step_val and prev_step_val > 0:
                drop_pct = round(((val - prev_step_val) / prev_step_val) * 100.0, 1)
                if steepest_drop is None or drop_pct < steepest_drop["drop_pct"]:
                    steepest_drop = {
                        "from_stage": ordered_steps[idx - 1][1],
                        "to_stage": label,
                        "drop_pct": drop_pct,
                    }
            pipeline_conversion.append(
                {
                    "key": key,
                    "label": label,
                    "count": val,
                    "pct_of_total": pct_of_total,
                    "step_change_pct": drop_pct,
                }
            )
            prev_step_val = val

        # Channel attribution
        source_rows = (
            apps_curr.values("source")
            .annotate(
                count=Count("id"),
                hired=Count("id", filter=Q(application_status=ApplicationStatus.ACCEPTED)),
            )
            .order_by("-count")
        )
        channel_attribution = [
            {
                "source": r["source"] or "direct",
                "count": r["count"],
                "percentage": round((r["count"] / curr_count) * 100.0, 1) if curr_count else 0.0,
                "hired": r["hired"],
                "hire_rate_pct": round((r["hired"] / r["count"]) * 100.0, 1) if r["count"] else 0.0,
            }
            for r in source_rows
        ]

        # Requisition performance
        req_qs = (
            jobs_qs.filter(job_status__in=[JobStatus.PUBLISHED, JobStatus.ON_HOLD, JobStatus.CLOSED])
            .select_related("department")
            .annotate(
                apps_count=Count("applications"),
                in_pipeline=Count(
                    "applications",
                    filter=Q(
                        applications__application_status__in=[
                            ApplicationStatus.REVIEWING,
                            ApplicationStatus.SHORTLISTED,
                            ApplicationStatus.INTERVIEW_SCHEDULED,
                            ApplicationStatus.OFFER_SENT,
                        ]
                    ),
                ),
                hired_count=Count(
                    "applications",
                    filter=Q(applications__application_status=ApplicationStatus.ACCEPTED),
                ),
            )
            .order_by("-apps_count")[:15]
        )
        requisition_performance = []
        for job in req_qs:
            conv = round((job.hired_count / job.apps_count) * 100.0, 1) if job.apps_count else 0.0
            job_tth = _avg_time_to_hire_days(apps_qs.filter(job=job))
            if conv >= 2.5 or (job_tth and job_tth <= 21):
                velocity = "High Velocity"
            elif job_tth and job_tth > 35:
                velocity = "Needs Attention"
            else:
                velocity = "On Target"
            requisition_performance.append(
                {
                    "id": job.id,
                    "job_title": job.job_title,
                    "department": job.department.value if job.department else "General",
                    "location": job.location,
                    "applications": job.apps_count,
                    "in_pipeline": job.in_pipeline,
                    "hired": job.hired_count,
                    "avg_time_days": job_tth,
                    "conversion_pct": conv,
                    "velocity": velocity,
                }
            )

        departments = [
            {"id": r["department_id"], "name": r["department__value"]}
            for r in Job.objects.filter(company=company, department__isnull=False)
            .values("department_id", "department__value")
            .distinct()
            .order_by("department__value")
        ]

        return {
            "range": normalized_range,
            "kpis": {
                "total_applications": curr_count,
                "total_applications_delta_pct": _pct_delta(curr_count, prev_count),
                "avg_time_to_hire_days": avg_tth,
                "avg_time_to_hire_delta_days": round(avg_tth - prev_tth, 1) if prev_tth else 0.0,
                "offer_acceptance_rate": acceptance_rate,
                "offers_extended": extended,
                "offers_accepted": accepted,
                "offers_declined": declined,
                "active_postings": active_postings,
                "draft_postings": draft_postings,
            },
            "inbound_velocity": inbound_velocity,
            "pipeline_conversion": pipeline_conversion,
            "bottleneck_insight": steepest_drop,
            "channel_attribution": channel_attribution,
            "requisition_performance": requisition_performance,
            "departments": departments,
        }

    return _cached(cache_key, 180, _build)


# ---------------------------------------------------------------------------
# 5. Admin Dashboard
# ---------------------------------------------------------------------------
def get_admin_dashboard(user) -> dict:
    def _build():
        now = timezone.now()
        month_start, _, prev_month_start, prev_month_end = _month_windows(now)
        active_cutoff = now - timedelta(days=30)
        ytd_start = now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)

        users_qs = User.objects.filter(is_active=True, suspended_at__isnull=True)
        total_users = User.objects.count()
        users_m = User.objects.filter(created_at__gte=month_start).count()
        users_pm = User.objects.filter(created_at__gte=prev_month_start, created_at__lte=prev_month_end).count()

        active_candidates = users_qs.filter(role=Role.CANDIDATE, last_login_at__gte=active_cutoff).count()
        active_recruiters = users_qs.filter(role=Role.RECRUITER, last_login_at__gte=active_cutoff).count()

        companies_total = Company.objects.count()
        companies_m = Company.objects.filter(created_at__gte=month_start).count()
        companies_pm = Company.objects.filter(created_at__gte=prev_month_start, created_at__lte=prev_month_end).count()

        pending_verifications = Company.objects.filter(
            verification_status__in=[CompanyVerificationStatus.PENDING, CompanyVerificationStatus.REVERIFICATION]
        ).count()

        active_jobs = Job.objects.filter(job_status=JobStatus.PUBLISHED).count()
        jobs_m = Job.objects.filter(published_at__gte=month_start).count()
        jobs_pm = Job.objects.filter(published_at__gte=prev_month_start, published_at__lte=prev_month_end).count()

        total_apps = Application.objects.count()
        apps_m = Application.objects.filter(applied_at__gte=month_start).count()
        apps_pm = Application.objects.filter(applied_at__gte=prev_month_start, applied_at__lte=prev_month_end).count()

        interviews_scheduled = Interview.objects.filter(interview_status=InterviewStatus.SCHEDULED).count()
        int_m = Interview.objects.filter(created_at__gte=month_start).count()
        int_pm = Interview.objects.filter(created_at__gte=prev_month_start, created_at__lte=prev_month_end).count()

        hired_ytd = Application.objects.filter(
            application_status=ApplicationStatus.ACCEPTED, hired_at__gte=ytd_start
        ).count()
        active_subs = CompanySubscription.objects.filter(
            status=SubscriptionStatus.ACTIVE
        ).count()
        subs_m = CompanySubscription.objects.filter(created_at__gte=month_start).count()
        subs_pm = CompanySubscription.objects.filter(
            created_at__gte=prev_month_start, created_at__lte=prev_month_end
        ).count()
        platform_mrr = _compute_mrr()

        recent_registrations = [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "role": u.role,
                "created_at": u.created_at.isoformat(),
            }
            for u in User.objects.order_by("-created_at")[:5]
        ]

        recent_postings = [
            {
                "id": j.id,
                "job_title": j.job_title,
                "company_name": j.company.name,
                "location": j.location,
                "job_status": j.job_status,
                "created_at": (j.published_at or j.created_at).isoformat(),
            }
            for j in Job.objects.select_related("company").order_by("-created_at")[:5]
        ]

        pending_reports = Report.objects.filter(status__in=[ReportStatus.PENDING, ReportStatus.IN_REVIEW]).count()
        open_questions = HelpQuestion.objects.filter(status=HelpQuestionStatus.OPEN).count()
        pending_verif_items = [
            {
                "kind": "verification",
                "title": f"Company Verification: {c.name}",
                "subtitle": c.verification_status,
                "link": f"/admin/companies/{c.id}",
            }
            for c in Company.objects.filter(
                verification_status__in=[CompanyVerificationStatus.PENDING, CompanyVerificationStatus.REVERIFICATION]
            ).order_by("-updated_at")[:3]
        ]
        pending_report_items = [
            {
                "kind": "report",
                "title": f"Flagged {r.target_type}: {r.reason[:40]}",
                "subtitle": r.status,
                "link": f"/admin/reports/{r.id}",
            }
            for r in Report.objects.filter(
                status__in=[ReportStatus.PENDING, ReportStatus.IN_REVIEW]
            ).order_by("-created_at")[:3]
        ]

        return {
            "kpis": {
                "total_users": total_users,
                "total_users_delta_pct": _pct_delta(users_m, users_pm),
                "active_candidates": active_candidates,
                "active_recruiters": active_recruiters,
                "registered_companies": companies_total,
                "registered_companies_delta_pct": _pct_delta(companies_m, companies_pm),
                "pending_verifications": pending_verifications,
                "active_jobs": active_jobs,
                "active_jobs_delta_pct": _pct_delta(jobs_m, jobs_pm),
                "total_applications": total_apps,
                "total_applications_delta_pct": _pct_delta(apps_m, apps_pm),
                "interviews_scheduled": interviews_scheduled,
                "interviews_delta_pct": _pct_delta(int_m, int_pm),
                "hired_candidates": hired_ytd,
                "active_subscriptions": active_subs,
                "active_subscriptions_delta_pct": _pct_delta(subs_m, subs_pm),
                "platform_mrr": str(platform_mrr),
            },
            "recent_registrations": recent_registrations,
            "recent_job_postings": recent_postings,
            "pending_actions": {
                "total_attention": pending_verifications + pending_reports + open_questions,
                "pending_verifications": pending_verifications,
                "pending_reports": pending_reports,
                "open_help_questions": open_questions,
                "items": (pending_verif_items + pending_report_items)[:5],
            },
        }

    return _cached("analytics:admin:dashboard", 120, _build)


# ---------------------------------------------------------------------------
# 6. Platform Analytics (Super Admin)
# ---------------------------------------------------------------------------
def get_admin_analytics(user, range_key: str = "30d", start_str: str = None, end_str: str = None) -> dict:
    start_dt, end_dt, prev_start, prev_end, normalized_range = _parse_range(range_key, start_str, end_str)
    cache_key = f"analytics:admin:platform:{normalized_range}:{start_str}:{end_str}"

    def _build():
        users_curr = User.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt).count()
        users_prev = User.objects.filter(created_at__gte=prev_start, created_at__lte=prev_end).count()

        jobs_curr = Job.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt).count()
        jobs_prev = Job.objects.filter(created_at__gte=prev_start, created_at__lte=prev_end).count()

        apps_curr = Application.objects.filter(applied_at__gte=start_dt, applied_at__lte=end_dt)
        apps_prev = Application.objects.filter(applied_at__gte=prev_start, applied_at__lte=prev_end)
        apps_curr_cnt = apps_curr.count()
        apps_prev_cnt = apps_prev.count()

        hired_curr = apps_curr.filter(application_status=ApplicationStatus.ACCEPTED).count()
        hired_prev = apps_prev.filter(application_status=ApplicationStatus.ACCEPTED).count()
        hiring_rate_curr = round((hired_curr / apps_curr_cnt) * 100.0, 1) if apps_curr_cnt else 0.0
        hiring_rate_prev = round((hired_prev / apps_prev_cnt) * 100.0, 1) if apps_prev_cnt else 0.0

        comp_curr = Company.objects.filter(created_at__gte=start_dt, created_at__lte=end_dt).count()
        comp_prev = Company.objects.filter(created_at__gte=prev_start, created_at__lte=prev_end).count()

        job_views_curr = ViewEvent.objects.filter(
            entity_type="job", viewed_at__gte=start_dt, viewed_at__lte=end_dt
        ).count()
        company_views_curr = ViewEvent.objects.filter(
            entity_type="company", viewed_at__gte=start_dt, viewed_at__lte=end_dt
        ).count()
        profile_views_curr = ViewEvent.objects.filter(
            entity_type="profile", viewed_at__gte=start_dt, viewed_at__lte=end_dt
        ).count()

        conv_rate = round((apps_curr_cnt / job_views_curr) * 100.0, 1) if job_views_curr else 0.0

        # Revenue trends (last 6 months)
        now = timezone.now()
        six_m_start = (now - timedelta(days=180)).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        rev_rows = (
            Payment.objects.filter(
                status=PaymentStatus.COMPLETED,
                transaction_type=TransactionType.CHARGE,
                created_at__gte=six_m_start,
            )
            .annotate(month=TruncMonth("created_at"))
            .values("month")
            .annotate(total=Sum("amount"))
            .order_by("month")
        )
        revenue_trends = [
            {"month": r["month"].strftime("%b %Y"), "revenue": float(r["total"] or 0)}
            for r in rev_rows
            if r["month"]
        ]

        # Growth & ViewEvent daily trends within selected range
        view_rows = (
            ViewEvent.objects.filter(viewed_at__gte=start_dt, viewed_at__lte=end_dt)
            .annotate(day=TruncDate("viewed_at"))
            .values("day")
            .annotate(
                job_views=Count("id", filter=Q(entity_type="job")),
                company_views=Count("id", filter=Q(entity_type="company")),
                profile_views=Count("id", filter=Q(entity_type="profile")),
            )
            .order_by("day")
        )
        views_series = [
            {
                "date": r["day"].isoformat(),
                "job_views": r["job_views"],
                "company_views": r["company_views"],
                "profile_views": r["profile_views"],
            }
            for r in view_rows
            if r["day"]
        ]

        # Top job categories
        top_categories = [
            {
                "name": r["job_category__value"] or "Uncategorized",
                "jobs_count": r["count"],
            }
            for r in Job.objects.filter(job_status=JobStatus.PUBLISHED)
            .values("job_category__value")
            .annotate(count=Count("id"))
            .order_by("-count")[:5]
        ]

        # Active companies leaderboard
        active_companies = [
            {
                "id": c.id,
                "name": c.name,
                "logo_url": resolve_public_file_url(c.logo_url),
                "active_posts": c.active_posts,
                "applications_count": c.apps_count,
            }
            for c in Company.objects.annotate(
                active_posts=Count("jobs", filter=Q(jobs__job_status=JobStatus.PUBLISHED), distinct=True),
                apps_count=Count("jobs__applications", distinct=True),
            )
            .filter(active_posts__gt=0)
            .order_by("-apps_count", "-active_posts")[:5]
        ]

        return {
            "range": normalized_range,
            "kpis": {
                "total_users": User.objects.count(),
                "users_delta_pct": _pct_delta(users_curr, users_prev),
                "job_postings": Job.objects.count(),
                "jobs_delta_pct": _pct_delta(jobs_curr, jobs_prev),
                "applications": Application.objects.count(),
                "applications_delta_pct": _pct_delta(apps_curr_cnt, apps_prev_cnt),
                "hiring_rate": hiring_rate_curr,
                "hiring_rate_delta_pct": round(hiring_rate_curr - hiring_rate_prev, 1),
                "companies": Company.objects.count(),
                "companies_delta_pct": _pct_delta(comp_curr, comp_prev),
                "conversion_rate": conv_rate,
                "mrr": str(_compute_mrr()),
            },
            "views_summary": {
                "job_views": job_views_curr,
                "company_views": company_views_curr,
                "profile_views": profile_views_curr,
                "series": views_series,
            },
            "revenue_trends": revenue_trends,
            "top_categories": top_categories,
            "active_companies": active_companies,
        }

    return _cached(cache_key, 180, _build)
