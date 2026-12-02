# UK food hygiene qualification evidence

Business standard: minimum Level 2 for food handlers, with suitable higher-level supervisor/HACCP training. Review the active operational roster and assess actual duties. This is not a universal statutory Level 2 or certificate-expiry requirement. FSA guidance requires suitable supervision, instruction and training; refresher requirements depend on the business and evidence.

A separate protected qualification ledger stores actual reviewed certificate title, provider, level, certificate reference, completion date, optional provider expiry, required business refresher due date, source document SHA-256 and server-attributed verifier. Only active owner/manager membership with effective records.signOff permission can record or revoke. An uploaded training source must match the member and organisation, be unarchived, have a hash and have a clean scan for that path. A clean scan is not proof of qualification authenticity; human review remains essential.

The register lists all active operational memberships for authorised verifiers and only the person's own entry for other operational members. It calculates missing evidence, changed/unavailable source, overdue, next 30 days and recorded current statuses in the UK calendar. Revocation retains history and audit events. New renewals use their own source. Existing generic training and quiz records are not automatically converted.

Limitations: new register is web-first; native editing and inspection export integration, full history navigation, automatic renewal notifications, job-specific requirements/waivers, and policy-controlled allocation of staff to shifts remain follow-up work. The current dashboard does not automatically prohibit work. No production migrations or certificate claims made by this commit. Apply forward migration and run fresh database/CI and hosted permission tests before deployment.

References: https://myhaccp.food.gov.uk/help/guidance/general-requirements-be-considered-each-prerequisite and https://www.food.gov.uk/business-guidance/food-hygiene-for-your-business
