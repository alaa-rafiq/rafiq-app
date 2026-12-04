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

const FACT_SECTIONS: [string, string][] = [
  ["boxed_warning", "alert"],
  ["indication", "check"],
  ["mechanism", "activity"],
  ["side_effect", "info"],
  ["contraindication", "x"],
  ["precaution", "shield"],
];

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
        {data?.drugs.map((drug: any, i: number) => {
          const rows = (data.brandRows?.[drug.id] ?? []).filter((r: any) => r.source_id);
          const primary = primaryBrandRow(rows, drug.id);
          const heading = brandLabel(primary, lang) ?? (lang === "ar" && drug.name_ar ? drug.name_ar : drug.generic_name);
          return (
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
              <h2>
                <bdi>{heading}</bdi>
              </h2>
              <p className="drug-en">
                <bdi>
                  {lang === "ar" && drug.name_ar ? `${drug.name_ar} · ` : ""}
                  {drug.generic_name}
                </bdi>
              </p>
              {!primary ? <p className="drug-nobrand">{t("library.noBrand")}</p> : null}
            </div>
            <Icon name="chevron" size={24} className="chev" />
          </Link>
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
  const sourcedBrands = brands.filter((b: any) => b.source_id);
  const brandGroups: { row: any; sources: string[] }[] = [];
  for (const b of [...brands].sort((a: any, c: any) => (a.region === "EG" ? -1 : 0) - (c.region === "EG" ? -1 : 0))) {
    const g = brandGroups.find((x) => sameBrand(x.row, b));
    if (g) {
      if (b.source_id && !g.sources.includes(b.source_id)) g.sources.push(b.source_id);
    } else {
      brandGroups.push({ row: b, sources: b.source_id ? [b.source_id] : [] });
    }
  }
  const primaryBrand = primaryBrandRow(sourcedBrands, drug.id);
  const detailPrimary = brandLabel(primaryBrand, lang);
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
            <bdi>{detailPrimary ?? (lang === "ar" && drug.name_ar ? drug.name_ar : drug.generic_name)}</bdi>
          </h1>
          <p className="drug-en">
            <bdi>
              {lang === "ar" && drug.name_ar ? `${drug.name_ar} · ` : ""}
              {drug.generic_name}
            </bdi>
          </p>
          {!detailPrimary ? <p className="drug-nobrand">{t("library.noBrand")}</p> : null}
          <p>
            <strong>{t("library.ingredient")}:</strong>{" "}
            <bdi>{drug.ingredient_ar ? `${drug.ingredient_ar} · ` : ""}{drug.active_ingredient}</bdi>
          </p>
          <p>
            <strong>{t("library.cls")}:</strong> <bdi>{drug.drug_class}</bdi>
          </p>
          <p className="brand-list">
            <strong>{t("library.brands")}:</strong>{" "}
            {brandGroups.map((g: any) => (
              <span key={g.row.brand_name} className="brand-chip">
                <bdi>{brandLabel(g.row, lang)}</bdi>
                <em className="brand-region">{g.row.region}</em>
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
        </div>
      </Card>
      <ReviewNote />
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
                      <bdi>{f.fact_text}</bdi>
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
