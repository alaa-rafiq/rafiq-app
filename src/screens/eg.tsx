import { Link } from "react-router-dom";
import { useLang } from "../i18n";
import { useAuth } from "../auth";
import { Card, PageHead } from "../components/ui";
import { Icon } from "../components/Icon";
import egData from "../data/eg-dementia.json";

// Products transcribed from the Egyptian Drug Authority database (EDDB) on the date in the data file.
// Nothing here is invented: trade name, composition, dosage form and applicant are as EDA registers them.
const MOLECULES = ["donepezil", "donepezil_memantine", "memantine", "rivastigmine", "galantamine"] as const;

type Product = {
  trade: string;
  composition: string;
  form: string;
  form_ar: string;
  company: string;
  molecule: string;
};

const data = egData as unknown as {
  verified_on: string;
  source: string;
  products: Product[];
};

export function egProductCount() {
  return data.products.length;
}

export function EgyptDementia() {
  const { t } = useLang();
  const { role } = useAuth();
  const products = data.products;

  return (
    <>
      <Link to={`/${role}/library`} className="back-link">
        <Icon name="arrow" size={22} /> {t("common.back")}
      </Link>
      <PageHead title={t("eg.title")} sub={t("eg.sub", { n: products.length })} icon="book" />
      <p className="notice" role="note">
        <Icon name="info" size={20} />
        {t("eg.source", { date: data.verified_on })}
      </p>
      <div className="stack">
        {MOLECULES.map((molecule) => {
          const rows = products.filter((p) => p.molecule === molecule);
          if (!rows.length) return null;
          return (
            <section className="stack" key={molecule} aria-label={t(`eg.molecules.${molecule}`)}>
              <h2 className="section-title">
                {t(`eg.molecules.${molecule}`)} <span className="muted">({rows.length})</span>
              </h2>
              <Link className="btn btn-ghost" to={`/${role}/library/${molecule}`}>
                <Icon name="book" size={20} /> {t("eg.safety")}
              </Link>
              {rows.map((p, i) => (
                <Card key={`${p.trade}-${p.composition}-${p.company}`} className="rise" style={{ "--i": i } as any}>
                  <h3 style={{ marginBottom: 6 }}>
                    <bdi dir="ltr">{p.trade}</bdi>
                  </h3>
                  <p className="muted" style={{ margin: 0 }}>
                    <bdi dir="ltr">{p.composition}</bdi>
                  </p>
                  <p style={{ margin: "8px 0 0" }}>
                    {p.form_ar ? <bdi>{p.form_ar}</bdi> : null}
                    <small className="muted" style={{ display: "block", marginTop: 2 }}>
                      {t("eg.originalForm")}: <bdi dir="ltr">{p.form}</bdi>
                    </small>
                  </p>
                  <p className="muted" style={{ margin: "6px 0 0" }}>
                    {t("eg.company")}: <bdi dir="ltr">{p.company}</bdi>
                  </p>
                </Card>
              ))}
            </section>
          );
        })}
      </div>
      <p className="muted" style={{ marginTop: 16 }}>
        <Icon name="alert" size={18} /> {t("library.draft")}
      </p>
    </>
  );
}
