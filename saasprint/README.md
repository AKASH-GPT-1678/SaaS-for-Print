# Printar API

The backend is a Java 21 and Spring Boot 4 API. Its interactive OpenAPI documentation is provided by
springdoc-openapi and is disabled by default so it is not exposed accidentally in a deployed environment.

## Enable Swagger UI

Configure the backend as described in `src/main/resources/application.properties.example`, then enable
the documentation for the current process.

PowerShell:

```powershell
$env:SWAGGER_ENABLED = "true"
.\mvnw.cmd spring-boot:run
```

macOS or Linux:

```bash
SWAGGER_ENABLED=true ./mvnw spring-boot:run
```

When the API is running on its default port, open:

- Swagger UI: `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`
- OpenAPI YAML: `http://localhost:8080/v3/api-docs.yaml`

The application needs its database and JWT configuration to start. AWS storage is disabled by default.
Document delivery uses HTTP and authenticated WebSockets; paid QR creation also needs the frontend's
Razorpay configuration.

## Call protected endpoints

1. Run `POST /auth/login` in Swagger UI.
2. Copy the `token` value from the response.
3. Select **Authorize** and paste the token. Do not add a `Bearer ` prefix; Swagger UI adds it.
4. The protected `/qr/**` operations can now be exercised for that account.

Do not commit access tokens, customer documents, database passwords, AWS credentials, or Razorpay keys.

## Verify

Run the backend tests from this directory:

```powershell
.\mvnw.cmd test
```

After starting the configured application with Swagger enabled, confirm that `/v3/api-docs` returns
an OpenAPI document and that Swagger UI groups the Authentication, Document Delivery, and QR Codes APIs.

## MVP deployment configuration

The tracked application.yml contains safe runtime defaults and is included in the Docker image.
The ignored application.properties remains local; never commit credentials from it.

Backend environment:

| Variable | Value |
| --- | --- |
| SPRING_DATASOURCE_URL | JDBC Postgres URL, e.g. jdbc:postgresql://HOST:5432/DATABASE |
| SPRING_DATASOURCE_USERNAME | Database username |
| SPRING_DATASOURCE_PASSWORD | Database password |
| JWT_SECRET | Private random signing key, at least 32 UTF-8 bytes |
| APP_FRONTEND_BASE_URL | Public frontend URL, without a trailing slash |
| APP_CORS_ALLOWED_ORIGINS | Allowed frontend origins, comma-separated, without trailing slashes |

DB_URL, DB_USERNAME, DB_PASSWORD, FRONTEND_BASE_URL and CORS_ALLOWED_ORIGINS aliases also work through
application.yml. Spring's standard names above override the YAML defaults. Hibernate currently uses
update to add the new account fields and print_jobs table; DDL_AUTO or
SPRING_JPA_HIBERNATE_DDL_AUTO can override it. Back up an existing database before schema updates.

Frontend environment:

- NEXT_PUBLIC_API_URL: public backend URL (set before the Next.js build).
- RAZORPAY_KEY_ID and RAZORPAY_SECRET_KEY: frontend server environment, for QR checkout.

The Dockerfile uses Render's PORT automatically. AWS and Swagger stay off unless explicitly enabled.

## Password reset email

The reset endpoints work without exposing account existence. Reset links expire in 15 minutes,
are stored only as SHA-256 hashes, and are consumed once. Repeated requests to an existing account
are limited to one email per minute. Changing or resetting a password invalidates previous JWTs
and stops file delivery to existing inbox sockets using those tokens.

For an HTTPS email service, configure:

- RESEND_API_KEY: a sending key from your Resend account.
- MAIL_FROM: a sender address/domain authorized by that account.
- APP_FRONTEND_BASE_URL: the frontend that serves /reset-password.

This uses the [Resend send-email API](https://resend.com/docs/api-reference/emails/send-email).
The HTTPS option is suitable for Render Free, which
[blocks outbound SMTP ports](https://render.com/docs/free).
No account or provider configuration is created automatically.

Alternatively, leave RESEND_API_KEY unset and configure MAIL_FROM plus SPRING_MAIL_HOST,
SPRING_MAIL_PORT, SPRING_MAIL_USERNAME, and SPRING_MAIL_PASSWORD for SMTP on a host that supports it.
STARTTLS and short connection/read timeouts are enabled. Without a sender configuration, the
forgot-password endpoint reports recovery unavailable; registration and login still work.

No real email is sent by the automated tests. Real provider credentials and delivery must be checked
separately after configuring your environment.

## Jobs, collection codes, and QR pause

Each upload request contains 1–20 file parts named file, receiverId, qrId, and an optional note
(up to 300 characters). Maximum 10 MB per file and 20 MB total; the multipart request limit allows
an extra 1 MB for form overhead. The complete batch is validated and read before any file is relayed.
The 202 response contains a job ID, collection code, file count, creation time, and NEW status.

Collection codes are allocated sequentially under a shop row lock, so two submissions to the same
shop cannot receive the same code. They identify a job within that shop; they are not login credentials.
GET /jobs returns the owner's latest 100 jobs. PATCH /jobs/{id}/status accepts NEW, PRINTING, or DONE.
Other shops cannot list or update those jobs.

Only job metadata is stored in Postgres. File contents and customer notes remain in the receiving
browser session. A refresh, navigation away from the inbox, or browser closure clears those files.
The UI explains this and lets the shop download them. An online, authenticated shop inbox is required
to upload. A 202 response means the files were relayed, not that a printer completed the job.

PATCH /qr/{id}/status accepts an active boolean for an owned, paid, generated QR. Uploads validate
that QR's status on the server. Generated and downloaded QR images now use a QR-specific URL.
An older shop-wide printed link is accepted only if there is exactly one paid, generated QR for the
shop; with multiple codes, download and print the updated QR images.

## Photo sheets

Open /photo-sheet from the dashboard. Prepared JPG/PNG photos are processed entirely in the browser
using pdf-lib. Choose 8/16 copies, 35 × 45 mm or 2 × 2 inch photo boxes, 4 × 6 inch or A4 paper,
and optional cutting guides. Extra sheets are generated when needed; photo boxes are never reduced
to fit more copies. Mismatched image proportions are preserved with white space and a warning.

Use the matching paper size and Actual size / 100% in the print dialog. Printer hardware margins,
paper handling, and physical dimensions still need a real print check. Cropping, retouching, and
editing existing PDFs are outside this version.

The frontend unit/component tests cover PDF geometry, exact image-copy counts, collection-code UI,
job status changes, QR actions, and password forms. Playwright checks real browser PDF downloads,
responsive layouts, settings, uploads, and custom 404 routing using mocked API boundaries.
MvpWorkflowTest boots the actual Spring application with an isolated H2 database and mocked email
delivery, so it checks authorization and persistence without requiring Postgres or external services.
LiveRelayTest also starts a real local HTTP/WebSocket server and verifies that uploaded file bytes,
notes, and collection codes reach the authenticated inbox, and that a revoked socket cannot receive
another upload.
