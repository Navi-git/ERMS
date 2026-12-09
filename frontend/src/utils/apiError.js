const FIELD_LABELS = {
  job_title: 'Job Title',
  job_category_id: 'Job Category',
  department_id: 'Department',
  experience_level_id: 'Experience Level',
  employment_type: 'Employment Type',
  work_mode_id: 'Work Mode',
  location: 'Location',
  openings: 'Openings',
  job_description: 'Job Description',
  requirements: 'Requirements',
  responsibilities: 'Responsibilities',
  salary_min: 'Minimum Salary',
  salary_max: 'Maximum Salary',
  salary_currency: 'Salary Currency',
  application_deadline: 'Application Deadline',
  non_field_errors: 'Validation',
};

function formatFieldLabel(key) {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/_id$/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Normalizes backend error responses (ApiError `{code, message}`, DRF `ValidationError`
 * field dicts, `{detail}`, `{errors}`, or network errors) into a user-friendly
 * `{ message, fieldErrors, code }` object.
 */
export function parseApiError(err, fallbackMessage = 'Something went wrong. Please try again.') {
  const status = err?.response?.status;
  const data = err?.response?.data;

  if (!data) {
    if (err?.message === 'Network Error') {
      return {
        message: 'Network error. Please check your connection and try again.',
        fieldErrors: [],
        code: 'network_error',
      };
    }
    return { message: fallbackMessage, fieldErrors: [], code: null };
  }

  const code = data.code || null;

  if (typeof data === 'string') {
    const clean = data.trim();
    if (clean && !clean.startsWith('<')) {
      return { message: clean, fieldErrors: [], code };
    }
    return {
      message: status >= 500 ? 'Server error occurred while processing your request.' : fallbackMessage,
      fieldErrors: [],
      code,
    };
  }

  if (typeof data.message === 'string' && data.message.trim()) {
    return { message: data.message.trim(), fieldErrors: [], code };
  }

  if (typeof data.detail === 'string' && data.detail.trim()) {
    return { message: data.detail.trim(), fieldErrors: [], code };
  }

  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const fieldErrors = data.detail.map((item) => String(item));
    return { message: fieldErrors[0], fieldErrors, code };
  }

  const errorObj =
    data.errors && typeof data.errors === 'object' && !Array.isArray(data.errors)
      ? data.errors
      : typeof data === 'object' && !Array.isArray(data)
      ? data
      : null;

  if (errorObj) {
    const fieldErrors = [];
    for (const [key, val] of Object.entries(errorObj)) {
      if (key === 'code' || key === 'status_code') continue;
      if (Array.isArray(val)) {
        val.forEach((msg) => {
          const text = typeof msg === 'object' && msg !== null ? JSON.stringify(msg) : String(msg);
          fieldErrors.push(key === 'non_field_errors' ? text : `${formatFieldLabel(key)}: ${text}`);
        });
      } else if (typeof val === 'string' && val.trim()) {
        fieldErrors.push(key === 'non_field_errors' ? val : `${formatFieldLabel(key)}: ${val}`);
      } else if (val && typeof val === 'object') {
        fieldErrors.push(`${formatFieldLabel(key)}: ${JSON.stringify(val)}`);
      }
    }

    if (fieldErrors.length > 0) {
      return {
        message: fieldErrors.length === 1 ? fieldErrors[0] : `${fieldErrors[0]} (+${fieldErrors.length - 1} more)`,
        fieldErrors,
        code,
      };
    }
  }

  return { message: fallbackMessage, fieldErrors: [], code };
}
