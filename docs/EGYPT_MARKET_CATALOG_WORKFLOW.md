# Egyptian medicine catalogue workflow

## Current scope
The shipped seed has 65 generic medicine records. It is a starter polypharmacy catalogue, not a complete Egyptian-market product list. The 24 added comorbidity generics are marked `market_status: not_verified_egypt`. Plavix and Nexium are international reference brands only; their Egyptian registration and current availability have not been confirmed in this project.

## Verify every local product
Use the Egyptian Drug Authority (EDA) Egyptian Drug Database: https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx
Search by generic name and trade name. For every product, record: trade name, active ingredient, strength, dosage form, route, manufacturer/applicant, registration number, registration status, source URL or captured EDA evidence, date checked, and reviewer. Do not convert an international label or pharmacy listing into an Egyptian-market claim without EDA confirmation.

## Pack image acceptance
A pack image is accepted only when it matches the exact brand, strength, dosage form, and manufacturer of the product record. Prefer an EDA/product-owner asset or an authorized manufacturer image. Store the source and retrieval date. Do not generate synthetic medicine packaging, infer a strength from a similar-looking box, or reuse one brand's image for another strength. If no verified image exists, keep the neutral placeholder; the generic record remains usable.

## Clinical content acceptance
Each formulation, indication, warning, contraindication, interaction, and management statement must have a source reference and a pharmacist review status. Record label version/date and market jurisdiction. Interaction records must distinguish a positive alert, an explicitly documented no-interaction result, and an unassessed pair. Absence from the interaction table must never be represented as safety.

## Voice aliases
`src/data/voice-drug-aliases.json` is only a speech-recognition dictionary. An alias does not create a local brand listing and must not be used to imply Egyptian registration.
