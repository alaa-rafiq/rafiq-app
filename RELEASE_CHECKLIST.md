# RAFIQ release checklist

This checklist separates source-code checks from checks that require the live Supabase/Vercel project or a qualified clinical reviewer.

## Verified locally in this archive

- `npm run validate:data` passes: all current medicine, brand, formulation, fact, source, and interaction references are internally consistent.
- `npm run validate:data` prints the current counts for medicines, brands, formulations, facts, sources and interaction records. The dataset is a starter catalogue grouped into Alzheimer's-treatment records and related-safety records, not a complete dementia or Egyptian-market catalogue. Any comorbidity generic added later must be marked as not verified for Egyptian registration and availability.
- The current dataset has 0 pharmacist-reviewed medicine records. Keep every medicine and interaction visibly marked as draft until a qualified pharmacist reviews the exact content and sources.
- Python source syntax checks pass for the included voice API and voice-generation script.
- Shipped JSON data files parse successfully.

## Required before production

1. Install dependencies with `npm ci`.
2. Run `npm run check` and `npm run build`; resolve every error before deployment.
3. Apply the SQL files to a staging Supabase project first, in the order they document, and test there before the live project.
4. Test Patient and Caregiver accounts separately, including attempts to access another account’s records and attempts to alter account roles.
5. Configure Edge Function secrets and Supabase Vault secrets outside the repository. Confirm the missed-dose function rejects requests without the private cron secret.
6. Test push notifications, duplicate prevention, timezone handling, expired subscriptions, and the cron schedule in staging.
7. Test dose logging for `taken`, `missed`, and `skipped`, including duplicate submissions and concurrent Patient/Caregiver actions.
8. Test voice capture and playback on current iPhone Safari and Android Chrome: permission denied, recording timeout, audio/mp4 and audio/webm, Arabic Egyptian speech recognition, TTS fallback, repeat/stop, and network failure. Deploy the authenticated `transcribe` Edge Function with `GROQ_API_KEY`; confirm the app reports a useful setup message if it is missing. Test voice API limits and failure behavior on the actual hosting platform. The in-process rate limiter is only defense in depth; configure platform-level limits as well.
9. Verify each intended Egyptian-market brand and exact pack/strength against the Egyptian Drug Authority database; an international reference brand is not evidence of Egyptian registration. Obtain approved pack photos from traceable product records. Review the drug library, formulations, brand-market claims, interaction severity, and patient-facing wording against current authoritative references. A technically consistent dataset is not proof of clinical accuracy or Egyptian market availability.
10. Confirm accessibility on a phone: Arabic RTL, English LTR, large text, contrast, keyboard/screen-reader labels, and tap targets.
11. Use demo accounts and synthetic patient data for demonstrations. Do not enter real patient health information until privacy, security, consent, and operational controls have been reviewed.

## Image policy

Medicine-pack images are optional visual aids. New generic entries intentionally have no invented pack photos; add images only after exact brand, strength, manufacturer and Egyptian registration are verified. A medicine record must remain fully usable by generic name, brand name, strength, dosage form, and route even when no image is available. Never infer the exact product or strength from an unverified image.
