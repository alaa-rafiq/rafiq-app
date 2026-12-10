import { Fragment } from "react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { useAsync } from "../lib/hooks";
import { brandLabel, getDrug, primaryBrandRow, sameBrand, searchDrugs } from "../lib/api";
import { Badge, Card, Empty, Field, PageHead, Skel } from "../components/ui";
import { Icon } from "../components/Icon";
import { PackArt } from "../components/art";
import contraAr from "../data/facts-ar.json";
import { egProductCount } from "./eg";

const FACT_SECTIONS: [string, string][] = [
  ["boxed_warning", "alert"],
  ["indication", "check"],
  ["mechanism", "activity"],
  ["side_effect", "info"],
  ["contraindication", "x"],
  ["precaution", "shield"],
];


function medicineCategory(drug: any): string {
  if (drug.library_group === "alzheimers_medicines") return "dementia";
  const id = String(drug.id ?? "");
  const cls = String(drug.drug_class ?? "").toLowerCase();
  if (/beta[- ]?(?:1[- ]?)?(?:adrenergic )?blocker|antiarrhythmic|cardiac|cardiovascular|calcium channel blocker|ace inhibitor|angiotensin.*receptor blocker|diuretic|statin/.test(cls)) return "heart";
  if (/antiplatelet|anticoagulant|coagulation/.test(cls)) return "blood";
  if (/antidepressant|antipsychotic|benzodiazepine|sedative|antiepileptic|antiparkinsonian|nmda/.test(cls)) return "nervous";
  if (/anticholinergic|antimuscarinic|urinary|cholinergic/.test(cls) || ["oxybutynin", "tolterodine", "bethanechol"].includes(id)) return "urinary";
  if (/nonsteroidal|nsaid|analgesic|corticosteroid/.test(cls)) return "pain";
  if (/antibiotic|antibacterial|antifungal/.test(cls)) return "infection";
  if (/prokinetic|antiemetic|gastro|proton pump inhibitor/.test(cls)) return "digestive";
  if (/antidiabetic|biguanide|sulfonylurea|insulin/.test(cls)) return "metabolic";
  if (/thyroid hormone/.test(cls)) return "hormones";
  if (/bronchodilator|beta-2 agonist|muscarinic antagonist/.test(cls)) return "respiratory";
  return "other";
}

const CATEGORY_ORDER = ["dementia", "heart", "blood", "metabolic", "digestive", "nervous", "urinary", "pain", "respiratory", "hormones", "infection", "other"];

function ReviewNote() {
  const { t } = useLang();
  return (
    <p className="review-note" role="note">
      <Icon name="alert" size={22} />
      <span>{t("library.disclaimer")}</span>
    </p>
  );
}

export function Library() {
  const { t, lang } = useLang();
  const { role } = useAuth();
  const [query, setQuery] = useState("");
  const { data, error, loading } = useAsync(() => searchDrugs(query), [query]);

  return (
    <>
      <PageHead title={t("library.title")} sub={data ? t("library.count", { n: data.drugs.length }) : undefined} icon="book" />
      <ReviewNote />
      <p className="notice" role="note"><Icon name="info" size={20} />{t("library.coverageNote")}</p>
      <Link to={`/${role}/dementia`} className="card druglink rise">
        <span className="iconwrap">
          <Icon name="heart" size={28} />
        </span>
        <div>
          <h2>{t("eg.entry")}</h2>
          <p className="muted" style={{ margin: 0 }}>{t("eg.entrySub", { n: egProductCount() })}</p>
        </div>
        <Icon name="chevron" size={24} className="chev" />
      </Link>
      <Field id="q" type="search" icon="search" label={t("library.search")} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      {error && (
        <p className="error" role="alert">
          {t("library.error")}
        </p>
      )}
      {loading && !data && (
        <>
          <Skel h={96} />
          <Skel h={96} />
        </>
      )}
      {!loading && !error && data?.drugs.length === 0 && (
        <Card>
          <Empty icon="search" title={t("library.none")} />
        </Card>
      )}
      <div className="stack">
        {CATEGORY_ORDER.map((category) => {
          const rows = (data?.drugs ?? []).filter((drug: any) => medicineCategory(drug) === category);
          if (!rows.length) return null;
          return (
            <section className="stack" key={category} aria-label={t(`library.categories.${category}`)}>
              <h2 className="section-title">{t(`library.categories.${category}`)} <span className="muted">({rows.length})</span></h2>
              {rows.map((drug: any, i: number) => (
                <Link key={drug.id} to={`/${role}/library/${drug.id}`} className="card druglink rise" style={{ "--i": i } as any}>
                  <span className={`iconwrap pack-wrap${drug.pack?.photo_url ? " has-photo" : " no-photo"}`}>
                    {drug.pack?.photo_url ? (
                      <>
                        <PackArt photo={drug.pack.photo_url} size={112} />
                        {drug.pack.photo_draft ? <em className="pack-flag">{t("library.imageDraft")}</em> : null}
                      </>
                    ) : (
                      <span className="no-photo-note">{t("library.noPhoto")}</span>
                    )}
                  </span>
                  <div>
                    <h2><bdi>{brandLabel(primaryBrandRow((data.brandRows?.[drug.id] ?? []).filter((r: any) => r.source_id), drug.id), lang) ?? drug.generic_name}</bdi></h2>
                    <p className="drug-en"><bdi>{drug.generic_name}</bdi></p>
                    <p className="muted drug-en"><bdi>{drug.drug_class}</bdi></p>
                    {drug.market_status === "not_verified_egypt" && <Badge tone="warn">{lang === "ar" ? "التوافر في مصر غير متحقق" : "Egypt availability unverified"}</Badge>}
                  </div>
                  <Icon name="chevron" size={24} className="chev" />
                </Link>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

export function DrugDetail() {
  const { id } = useParams();
  const { t, lang } = useLang();
  const { role } = useAuth();
  const { data, error } = useAsync(() => getDrug(id ?? ""), [id]);

  if (error)
    return (
      <p className="error" role="alert">
        {t("library.error")}
      </p>
    );
  if (!data)
    return (
      <>
        <Skel h={200} />
        <Skel h={140} />
      </>
    );

  const { drug, brands, forms, facts, sources } = data;
  const detailBrand = brandLabel(primaryBrandRow(brands.filter((b: any) => b.source_id), drug.id), lang);
  const brandGroups: { row: any; sources: string[] }[] = [];
  for (const b of [...brands].sort((a: any, c: any) => (a.region === "EG" ? -1 : 0) - (c.region === "EG" ? -1 : 0))) {
    const g = brandGroups.find((x) => sameBrand(x.row, b));
    if (g) {
      if (b.source_id && !g.sources.includes(b.source_id)) g.sources.push(b.source_id);
    } else {
      brandGroups.push({ row: b, sources: b.source_id ? [b.source_id] : [] });
    }
  }
  // Citation order is worked out from the data in document order, before anything renders.
  // It used to be filled by sup() while the JSX below was building, so the reference list was
  // read out of a map that was still empty: later facts showed a number with no matching entry.
  const sourceById = new Map<string, any>(sources.map((s: any) => [s.id, s]));
  const citedIds: string[] = [];
  const cite = (sid?: string) => {
    if (!sid || !sourceById.has(sid) || citedIds.includes(sid)) return;
    citedIds.push(sid);
  };
  for (const g of brandGroups) for (const sid of g.sources) cite(sid);
  for (const f of forms) cite(f.source_id);
  for (const [category] of FACT_SECTIONS)
    for (const f of facts.filter((x: any) => x.category === category)) cite(f.source_id);

  const numOf = (sid?: string) => (sid && citedIds.includes(sid) ? citedIds.indexOf(sid) + 1 : 0);

  const sup = (sid?: string) => {
    const n = numOf(sid);
    if (!sid || !n) return null;
    return (
      <sup className="src-sup">
        <a
          href={`#src-${sid}`}
          onClick={(e) => {
            e.preventDefault();
            const el = document.getElementById(`src-${sid}`);
            if (el) {
              el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
              el.classList.add("src-flash");
              setTimeout(() => el.classList.remove("src-flash"), 1800);
            }
          }}
        >
          [{n}]
        </a>
      </sup>
    );
  };

  const usedSources = citedIds.map((sid) => sourceById.get(sid)).filter(Boolean);

  return (
    <>
      <Card className="drug-head rise">
        <div className={`pkg-placeholder${drug.pack?.photo_url ? " has-photo" : ""}`} role="img" aria-label={t("library.image")}>
          {drug.pack?.photo_url ? <PackArt photo={drug.pack.photo_url} size={280} /> : null}
          {drug.pack?.photo_url && drug.pack?.photo_draft ? <em className="pack-flag">{t("library.imageDraft")}</em> : null}
          {drug.pack?.photo_url ? null : (
            <>
              <strong>{t("library.image")}</strong>
              <small>{t("library.imageNote")}</small>
            </>
          )}
        </div>
        <div>
          <h1>
            <bdi>{detailBrand ?? drug.generic_name}</bdi>
          </h1>
          <p className="drug-en">
            <bdi>{drug.generic_name}</bdi>
          </p>
          <p>
            <strong>{t("library.ingredient")}:</strong> <bdi>{drug.active_ingredient}</bdi>
          </p>
          <p>
            <strong>{t("library.cls")}:</strong> <bdi>{drug.drug_class}</bdi>
          </p>
          <p className="brand-list">
            <strong>{t("library.brands")}:</strong>{" "}
            {brandGroups.map((g: any) => (
              <span key={g.row.brand_name} className="brand-chip">
                <bdi>{brandLabel(g.row, lang)}</bdi>
                {g.row.region === "EG" || g.row.region === "US" ? (
                  <em className="brand-region">{g.row.region}</em>
                ) : g.row.region ? (
                  <em className="brand-region">{t("library.intlRef")}</em>
                ) : null}
                {g.sources.map((sid: string) => (
                  <span key={sid}>{sup(sid)}</span>
                ))}
              </span>
            ))}
          </p>
          {drug.review_status !== "pharmacist_reviewed" && (
            <Badge tone="warn" icon="alert">
              {t("library.draft")}
            </Badge>
          )}
          {drug.market_status === "not_verified_egypt" && (
            <Badge tone="warn">{lang === "ar" ? "التوافر في مصر غير متحقق" : "Egypt availability unverified"}</Badge>
          )}
        </div>
      </Card>
      <ReviewNote />
      {forms.length === 0 && (
        <p className="notice" role="note">
          <Icon name="info" size={20} />
          {lang === "ar" ? "لسه مفيش تركيزات أو أشكال صيدلية موثقة في المكتبة للدواء ده. ما تستخدمش الصفحة دي لتحديد الجرعة أو اختيار المستحضر." : "No verified strengths or dosage forms are recorded for this medicine yet. Do not use this page to choose a product or dose."}
        </p>
      )}
      {forms.length > 0 && (
      <Card className="fact-card">
        <h2>
          <Icon name="pill" size={22} />
          {t("library.forms")}
        </h2>
        <ul className="list">
          {forms.map((f: any) => (
            <li key={f.id}>
              <bdi>
                {f.dosage_form} ({f.route})
              </bdi>
              : {f.strength ? <bdi>{f.strength}</bdi> : <em>{t("library.strengthSee")}</em>}
              {sup(f.source_id)}
            </li>
          ))}
        </ul>
      </Card>
      )}
      {FACT_SECTIONS.map(([category, icon], i) => {
        const rows = facts.filter((f: any) => f.category === category);
        if (rows.length === 0) return null;
        return (
          <Fragment key={category}>
          {category === "boxed_warning" && role === "patient" && <p className="boxed-note" role="note">{t("library.boxedPatientNote")}</p>}
          <Card className={`fact-card rise${category === "boxed_warning" ? " boxed" : ""}`} style={{ "--i": i } as any}>
            <details open={category === "boxed_warning" || category === "indication"}>
            <summary className="sum">
              <h2 style={{ display: "inline-flex" }}>
                <Icon name={icon} size={22} />
                {t(`library.${category}`)}
              </h2>
            </summary>
            {lang === "ar" && rows.some((f: any) => !(contraAr as Record<string, string>)[f.fact_text]) && (
              <p className="muted">{t("library.translationMissing")}</p>
            )}
            <ul>
              {rows.map((f: any) => (
                <li key={f.fact_text}>
                  {lang === "ar" && (contraAr as Record<string, string>)[f.fact_text] ? (
                    <>
                      <span>{(contraAr as Record<string, string>)[f.fact_text]}</span>
                      {sup(f.source_id)}
                      <details className="orig">
                        <summary className="muted">اعرض النص الأصلي</summary>
                        <bdi dir="ltr" className="muted">{f.fact_text}</bdi>
                      </details>
                    </>
                  ) : (
                    <>
                      {lang === "ar" && <span className="muted">{t("library.originalText")}: </span>}
                      <bdi dir={lang === "ar" ? "ltr" : undefined}>{f.fact_text}</bdi>
                      {sup(f.source_id)}
                    </>
                  )}
                </li>
              ))}
            </ul>
            </details>
          </Card>
          </Fragment>
        );
      })}
      <Card>
        <details open>
          <summary className="sum">
            <h2 style={{ display: "inline-flex" }}>
              <Icon name="file" size={22} />
              {t("library.sources")}
            </h2>
          </summary>
          <ol className="srclist" dir="ltr">
            {usedSources.map(
              (s: any) =>
                s && (
                  <li key={s.id} id={`src-${s.id}`}>
                    {s.title}. {s.publisher}. {s.label_version}. {t("library.accessed")} {s.accessed_on}.{" "}
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.url}
                    </a>
                  </li>
                ),
            )}
          </ol>
        </details>
      </Card>
    </>
  );
}
