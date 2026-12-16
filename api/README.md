# ResolveX Backend API

Django REST Framework backend for **ResolveX** — a centralized hospital issue reporting, triage, technician assignment, resolution verification, and management analytics platform designed for **Himalaya Care Hospital (Pokhara, Nepal)**.

## Architecture Highlights
- **Dedicated modular `apps/` layout:** `apps.core`, `apps.organizations`, `apps.accounts`, `apps.tickets`, `apps.analytics`.
- **`GenericAPIView`-only REST APIs:** Every endpoint inherits from `apps.core.views.BaseGenericAPIView` (`rest_framework.generics.GenericAPIView`) with explicit HTTP method handlers — no `ViewSet`s or routers.
- **Centralized API Response Format:** All successful, paginated, and error responses return `{StatusCode, IsSuccess, ErrorMessage, Result}`.
- **OpenAPI 3.0.3 (Swagger UI & ReDoc):** Powered by `drf-spectacular` with zero schema warnings and built-in JWT Bearer authorization.
- **JWT Auth + Strict RBAC:** Enforces `EMPLOYEE`, `SUPERVISOR`, `TECHNICIAN`, and `MANAGEMENT` permissions, object-level ticket visibility, internal-note isolation, and refresh-token blacklisting on logout.

## Quick Start (Windows PowerShell)

```powershell
# 1. Run migrations
.\api\resolvex-env\Scripts\python.exe api\manage.py migrate

# 2. Seed Himalaya Care Hospital departments, equipment & demo accounts (idempotent)
.\api\resolvex-env\Scripts\python.exe api\manage.py seed_resolvex

# 3. Start the development server
.\api\resolvex-env\Scripts\python.exe api\manage.py runserver
```

## API Documentation (Swagger 3.0)
- **Swagger UI (OpenAPI 3.0):** `http://127.0.0.1:8000/api/docs/`
- **ReDoc:** `http://127.0.0.1:8000/api/redoc/`
- **OpenAPI 3.0 Schema:** `http://127.0.0.1:8000/api/schema/`

## Seeded Demo Accounts (Password: `ResolveX@2026`)
| Name | Role | Department | Email |
|---|---|---|---|
| Sita Gurung | `EMPLOYEE` | Emergency | `sita.gurung@himalayacare.org` |
| Prakash Poudel | `EMPLOYEE` | Pharmacy | `prakash.poudel@himalayacare.org` |
| Dr. Anil Sharma | `SUPERVISOR` | Emergency | `anil.sharma@himalayacare.org` |
| Rajesh Adhikari | `TECHNICIAN` | Biomedical & IT Maintenance | `rajesh.adhikari@himalayacare.org` |
| Bikash Thapa | `TECHNICIAN` | Biomedical & IT Maintenance | `bikash.thapa@himalayacare.org` |
| Meera Karki | `MANAGEMENT` | Administration | `meera.karki@himalayacare.org` |

## Running Tests & Schema Validation

```powershell
.\api\resolvex-env\Scripts\python.exe api\manage.py test apps --verbosity=2
.\api\resolvex-env\Scripts\python.exe api\manage.py spectacular --validate --fail-on-warn --file NUL
```
