from io import BytesIO
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

from .currency import format_currency


def generate_invoice_pdf_bytes(invoice) -> bytes:
    """Render a clean, branded TalentBridge invoice PDF matching the Figma Invoice Detail layout."""
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    # Header bar
    c.setFillColor(colors.HexColor("#0058be"))
    c.rect(0, height - 32 * mm, width, 32 * mm, fill=1, stroke=0)

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 20)
    c.drawString(20 * mm, height - 16 * mm, "TalentBridge")
    c.setFont("Helvetica", 10)
    c.drawString(20 * mm, height - 23 * mm, "Enterprise Recruitment Management System")

    c.setFont("Helvetica-Bold", 16)
    c.drawRightString(width - 20 * mm, height - 16 * mm, "INVOICE")
    c.setFont("Helvetica", 10)
    c.drawRightString(width - 20 * mm, height - 23 * mm, f"{invoice.invoice_number}  |  {invoice.status.upper()}")

    # Billed From & Billed To
    y = height - 48 * mm
    c.setFillColor(colors.HexColor("#475569"))
    c.setFont("Helvetica-Bold", 9)
    c.drawString(20 * mm, y, "BILLED FROM")
    c.drawString(110 * mm, y, "BILLED TO")

    y -= 6 * mm
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "TalentBridge Technologies Pvt. Ltd.")
    company = invoice.company
    c.drawString(110 * mm, y, company.billing_name or company.name)

    y -= 5 * mm
    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#334155"))
    c.drawString(20 * mm, y, "Bengaluru, Karnataka, India")
    c.drawString(110 * mm, y, company.billing_email or company.email or "")

    y -= 5 * mm
    c.drawString(20 * mm, y, "billing@talentbridge.io")
    c.drawString(110 * mm, y, (company.billing_address or company.headquarters_address or "")[:55])

    # Meta row
    y -= 12 * mm
    c.setStrokeColor(colors.HexColor("#e2e8f0"))
    c.line(20 * mm, y, width - 20 * mm, y)
    y -= 7 * mm
    c.setFont("Helvetica", 9)
    c.setFillColor(colors.HexColor("#475569"))
    c.drawString(20 * mm, y, f"Issue Date: {invoice.issue_date.strftime('%b %d, %Y')}")
    if invoice.due_date:
        c.drawString(80 * mm, y, f"Due Date: {invoice.due_date.strftime('%b %d, %Y')}")
    c.drawRightString(width - 20 * mm, y, f"Currency: {invoice.currency}")

    # Line items table header
    y -= 12 * mm
    c.setFillColor(colors.HexColor("#f1f5f9"))
    c.rect(20 * mm, y - 2 * mm, width - 40 * mm, 8 * mm, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(23 * mm, y + 0.5 * mm, "DESCRIPTION")
    c.drawRightString(135 * mm, y + 0.5 * mm, "QTY")
    c.drawRightString(162 * mm, y + 0.5 * mm, "UNIT PRICE")
    c.drawRightString(width - 23 * mm, y + 0.5 * mm, "AMOUNT")

    # Line items
    y -= 9 * mm
    c.setFont("Helvetica", 9.5)
    items = (invoice.line_items or {}).get("items", [])
    for item in items:
        c.setFillColor(colors.HexColor("#1e293b"))
        c.drawString(23 * mm, y, str(item.get("description", ""))[:60])
        c.drawRightString(135 * mm, y, str(item.get("quantity", 1)))
        c.drawRightString(162 * mm, y, format_currency(item.get("unit_price", item.get("amount", 0)), invoice.currency))
        c.drawRightString(width - 23 * mm, y, format_currency(item.get("amount", 0), invoice.currency))
        y -= 7 * mm

    # Totals
    y -= 6 * mm
    c.setStrokeColor(colors.HexColor("#e2e8f0"))
    c.line(115 * mm, y, width - 20 * mm, y)
    y -= 7 * mm

    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#475569"))
    c.drawString(120 * mm, y, "Subtotal")
    c.setFillColor(colors.HexColor("#0f172a"))
    c.drawRightString(width - 23 * mm, y, format_currency(invoice.subtotal, invoice.currency))

    y -= 6 * mm
    tax_label = "GST" if invoice.currency == "INR" else "VAT/Tax"
    c.setFillColor(colors.HexColor("#475569"))
    c.drawString(120 * mm, y, f"{tax_label} ({invoice.tax_rate}%)")
    c.setFillColor(colors.HexColor("#0f172a"))
    c.drawRightString(width - 23 * mm, y, format_currency(invoice.tax_amount, invoice.currency))

    y -= 8 * mm
    c.setFont("Helvetica-Bold", 11)
    c.drawString(120 * mm, y, "Total")
    c.drawRightString(width - 23 * mm, y, format_currency(invoice.total_amount, invoice.currency))

    # Footer
    c.setFont("Helvetica", 8.5)
    c.setFillColor(colors.HexColor("#94a3b8"))
    c.drawCentredString(width / 2, 18 * mm, "Thank you for recruiting with TalentBridge. This is a computer-generated invoice.")

    c.showPage()
    c.save()
    return buffer.getvalue()


def save_invoice_pdf(invoice) -> str:
    """Generate and persist the invoice PDF, updating invoice.pdf_url."""
    pdf_bytes = generate_invoice_pdf_bytes(invoice)
    rel_path = f"invoices/{invoice.invoice_number}.pdf"
    if default_storage.exists(rel_path):
        default_storage.delete(rel_path)
    saved_path = default_storage.save(rel_path, ContentFile(pdf_bytes))
    url = default_storage.url(saved_path)
    invoice.pdf_url = url
    invoice.save(update_fields=["pdf_url"])
    return url
