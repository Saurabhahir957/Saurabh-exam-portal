# Certificates & QR Verification

## Design & Format
- **Layout:** A4 Landscape PDF (`src/services/certificateService.ts`) in Navy Blue (`#0F294A`), Ivory (`#FDFBF5`), and Metallic Gold (`#B8923A`).
- **Types:** Certificate of Achievement and Certificate of Participation.
- **QR Verification:** Embedded QR code linking to `#/verify/<verification_code>`.
- **Disclaimer:** Clearly states that the certificate is an institutional assessment record issued by SAURABH EXAM PORTAL and is not an official Maharashtra State Board qualification.

## Privacy & Security
- `public.get_certificate_verification(p_code)` returns only minimal verification fields (status, certificate type, recipient name, exam title, grade, issue date, revocation reason). It never exposes email addresses, marksheets, or full profiles.
- Administrators can revoke or reissue certificates from **Admin -> Certificates**.
