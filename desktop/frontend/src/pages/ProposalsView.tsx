import { EProposalStatus, IRelationProposal, IRelationTypeDef } from "../models";
import { ITranslations } from "../i18n";

type TProposalsViewProps = {
  t: ITranslations;
  vocabulary: IRelationTypeDef[];
  proposals: IRelationProposal[];
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
};

/**
 * Relation vocabulary and agent proposal governance screen modeled on
 * propuestas_y_vocabulario_de_relaciones_herbarium_v0.1.0.
 *
 * @param props - Vocabulary list, proposals list, and approval/rejection callbacks.
 * @returns Proposals and vocabulary view element.
 */
export function ProposalsView({
  t,
  vocabulary,
  proposals,
  onApprove,
  onReject,
}: TProposalsViewProps) {
  const pending = proposals.filter((p) => p.status === EProposalStatus.Pending);

  return (
    <div class="max-w-6xl mx-auto px-6 py-7 flex flex-col gap-6">
      <header class="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div class="font-mono text-[11px] uppercase tracking-wider text-tertiary mb-1">
            Ontological Governance · vocabulary/relations.yaml
          </div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">
            {t.relationProposals}
          </h1>
        </div>
        <div class="flex gap-2 font-mono text-xs">
          <span class="px-3 py-1.5 rounded-md bg-tertiary-soft text-tertiary border border-tertiary-border">
            {t.pendingCount(pending.length)}
          </span>
          <span class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-on-surface-variant">
            {t.canonicalTypesCount(vocabulary.length)}
          </span>
        </div>
      </header>

      <section class="flex flex-col gap-3">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.pendingProposals}</h2>

        {pending.length === 0 ? (
          <div class="bg-surface-low border border-hairline rounded-xl p-6 text-sm text-secondary">
            {t.emptyProposals}
          </div>
        ) : (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pending.map((prop) => (
              <article
                key={prop.id}
                class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div class="flex flex-col gap-2.5">
                  <div class="flex items-center justify-between gap-2 font-mono text-xs">
                    <span class="px-2 py-0.5 rounded bg-primary-soft text-primary font-medium">
                      {prop.name}
                    </span>
                    <span class="text-secondary">
                      {t.inverseFieldLabel}: {prop.inverse_label}
                    </span>
                  </div>

                  <div class="bg-surface-lowest border border-hairline rounded-lg p-3 text-sm text-on-surface">
                    "{prop.meaning}"
                  </div>

                  <div class="font-mono text-xs text-secondary">
                    {t.exampleLabel}: <span class="text-on-surface-variant">{prop.example}</span>
                  </div>

                  {prop.source_slug && prop.target_slug && (
                    <div class="font-mono text-xs px-3 py-2 rounded bg-tertiary-soft text-tertiary border border-tertiary-border">
                      {t.waitingEdgeLabel}: {prop.source_slug} ({prop.name}) {prop.target_slug} —{" "}
                      {prop.reason}
                    </div>
                  )}
                </div>

                <div class="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                  <button
                    type="button"
                    onClick={() => void onReject(prop.id)}
                    class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface-variant hover:text-error hover:border-error/40 cursor-pointer"
                  >
                    {t.reject}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onApprove(prop.id)}
                    class="px-3.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    {t.approve}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section class="bg-surface-low border border-hairline rounded-xl overflow-hidden">
        <div class="px-5 py-4 border-b border-hairline">
          <h2 class="font-serif text-2xl text-on-surface m-0">{t.approvedVocabulary}</h2>
        </div>
        <div class="divide-y divide-hairline">
          {vocabulary.map((def) => (
            <div
              key={def.name}
              class="px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-sm"
            >
              <div class="md:col-span-3 font-mono text-xs text-primary font-medium">{def.name}</div>
              <div class="md:col-span-3 font-mono text-xs text-secondary">{def.inverse_label}</div>
              <div class="md:col-span-6 text-on-surface-variant text-xs">{def.meaning}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
