import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'src/data/seed-base.json'), 'utf8'));
const fail = [];
const allowedGroups = new Set(['alzheimers_medicines', 'related_safety_medicines']);
const allowedReviewStatuses = new Set(['draft_unreviewed', 'pharmacist_reviewed']);
const allowedInteractionSeverities = new Set(['major', 'moderate', 'minor', 'none', 'label']);

const checkUnique = (rows, label) => {
  const ids = rows.map((x) => x.id).filter(Boolean);
  if (new Set(ids).size !== ids.length) fail.push(`${label}: duplicate IDs`);
};

const drugs = data.drugs ?? [];
const drugIds = new Set(drugs.map((x) => x.id));
const sourceIds = new Set((data.drug_sources ?? []).map((x) => x.id));
const interactionSourceIds = new Set((data.interaction_sources ?? []).map((x) => x.id));
const aliasPath = path.join(root, 'src/data/voice-drug-aliases.json');
const voiceAliases = fs.existsSync(aliasPath) ? (JSON.parse(fs.readFileSync(aliasPath, 'utf8')).aliases ?? []) : [];

for (const table of [
  'drugs', 'drug_sources', 'interaction_sources', 'drug_brand_names',
  'drug_formulations', 'drug_facts', 'drug_interactions',
]) checkUnique(data[table] ?? [], table);

for (const drug of drugs) {
  if (!drug.library_group || !allowedGroups.has(drug.library_group)) {
    fail.push(`drugs/${drug.id}: invalid or missing library_group`);
  }
  if (!drug.review_status || !allowedReviewStatuses.has(drug.review_status)) {
    fail.push(`drugs/${drug.id}: invalid or missing review_status`);
  }
}

for (const table of ['drug_brand_names', 'drug_formulations', 'drug_facts']) {
  for (const row of data[table] ?? []) {
    if (!drugIds.has(row.drug_id)) fail.push(`${table}/${row.id}: unknown drug_id ${row.drug_id}`);
    if (row.source_id && !sourceIds.has(row.source_id)) {
      fail.push(`${table}/${row.id}: unknown source_id ${row.source_id}`);
    }
  }
}

const seenPairs = new Set();
for (const row of data.drug_interactions ?? []) {
  if (!drugIds.has(row.drug_a_id)) fail.push(`drug_interactions/${row.id}: unknown drug_a_id`);
  if (!drugIds.has(row.drug_b_id)) fail.push(`drug_interactions/${row.id}: unknown drug_b_id`);
  if (row.drug_a_id === row.drug_b_id) fail.push(`drug_interactions/${row.id}: self-interaction`);
  const pairKey = [row.drug_a_id, row.drug_b_id].sort().join('::');
  if (seenPairs.has(pairKey)) fail.push(`drug_interactions/${row.id}: duplicate unordered drug pair`);
  seenPairs.add(pairKey);
  if (!allowedInteractionSeverities.has(row.severity)) {
    fail.push(`drug_interactions/${row.id}: unknown severity ${row.severity}`);
  }
  if (!row.review_status || !allowedReviewStatuses.has(row.review_status)) {
    fail.push(`drug_interactions/${row.id}: invalid or missing review_status`);
  }
  if (row.source_id && !interactionSourceIds.has(row.source_id)) {
    fail.push(`drug_interactions/${row.id}: unknown interaction source ${row.source_id}`);
  }
}
for (const alias of voiceAliases) {
  if (!drugIds.has(alias.drug_id)) fail.push(`voice-drug-aliases/${alias.alias}: unknown drug_id ${alias.drug_id}`);
  if (!alias.alias || !alias.alias.trim()) fail.push('voice-drug-aliases: blank alias');
}

const reviewed = drugs.filter((x) => x.review_status === 'pharmacist_reviewed').length;
const core = drugs.filter((x) => x.library_group === 'alzheimers_medicines').length;
const related = drugs.filter((x) => x.library_group === 'related_safety_medicines').length;

if (fail.length) {
  console.error('Drug data validation failed:');
  for (const issue of fail) console.error(`- ${issue}`);
  process.exit(1);
}

console.log(
  `Drug data references OK: ${drugs.length} medicines (${core} Alzheimer’s-treatment records, ${related} related-safety records), ` +
  `${(data.drug_brand_names ?? []).length} brands, ${(data.drug_formulations ?? []).length} formulations, ` +
  `${(data.drug_facts ?? []).length} facts, ${(data.drug_interactions ?? []).length} interaction records.`
);
console.log(
  `Pharmacist-reviewed medicine records: ${reviewed}/${drugs.length}. ` +
  'All unreviewed records must remain visibly marked as draft and must not be presented as clinically approved.'
);
