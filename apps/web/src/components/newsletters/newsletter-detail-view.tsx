"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  DropdownMenu,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@repo/ui/client";
import { hasWorkspaceRoleAtLeast, type NewsletterData } from "@repo/shared";
import { WorkspacePageShell } from "@/components/app/workspace-page-chrome";
import { CampaignsTable } from "@/components/campaigns/campaigns-table";
import { FeatureLock } from "@/components/contacts/feature-lock";
import { NewsletterModal } from "@/components/newsletters/newsletter-modal";
import { ConfirmModal } from "@/components/template-builder/modals/confirm-modal";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { getApiErrorMessage, isApiErrorCode } from "@/lib/api-error";
import { useCampaigns } from "@/lib/campaigns/campaign-hooks";
import {
  useCreateEdition,
  useDeleteNewsletter,
  useNewsletter,
} from "@/lib/newsletters/newsletter-hooks";
import { isTemplateAccessMode } from "@/lib/org/template-access-mode";
import { useTemplates } from "@/lib/templates/template-hooks";

const EDITION_LIMIT = 100;

export function NewsletterDetailView({
  newsletterId,
}: {
  newsletterId: string;
}) {
  const { workspace } = useWorkspace();
  const newsletterQuery = useNewsletter(newsletterId);
  const newsletter = newsletterQuery.data;

  return (
    <WorkspacePageShell className="flex flex-col gap-5">
      <Link
        href={`/${workspace.slug}/campaigns/newsletters`}
        className="w-fit text-sm text-text-2 hover:underline"
      >
        ← All newsletters
      </Link>
      {newsletter ? (
        <NewsletterContent key={newsletter.id} newsletter={newsletter} />
      ) : isApiErrorCode(newsletterQuery.error, "NOT_FOUND") ? (
        <EmptyState
          title="Newsletter not found"
          description="It may have been deleted."
        />
      ) : newsletterQuery.isError ? (
        <ErrorState
          title="We couldn't load this newsletter"
          description={getApiErrorMessage(newsletterQuery.error)}
          onRetry={() => void newsletterQuery.refetch()}
        />
      ) : (
        <Skeleton />
      )}
    </WorkspacePageShell>
  );
}

function NewsletterContent({ newsletter }: { newsletter: NewsletterData }) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { organizations } = useSession();
  const organization = organizations.find(
    (item) => item.id === workspace.organizationId,
  );
  const locked = organization ? isTemplateAccessMode(organization) : false;
  const canEdit =
    hasWorkspaceRoleAtLeast(workspace.role, ["admin", "owner"]) && !locked;
  const templatesQuery = useTemplates();
  const editionsQuery = useCampaigns({
    newsletterId: newsletter.id,
    limit: EDITION_LIMIT,
  });
  const editions = editionsQuery.data;
  const createEdition = useCreateEdition();
  const remove = useDeleteNewsletter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isTemplateArchived =
    templatesQuery.data?.some((item) => item.id === newsletter.templateId) ===
    false;

  const settings = [
    ["Template", newsletter.templateName],
    ["Subject", newsletter.subject ?? "From the template"],
    ["List", newsletter.listName ?? "No list"],
    ["Send provider", newsletter.sendProviderName ?? "Workspace default"],
  ];

  function renderEditions() {
    if (!editions) {
      return editionsQuery.isError ? (
        <ErrorState
          title="We couldn't load editions"
          description={getApiErrorMessage(editionsQuery.error)}
          onRetry={() => void editionsQuery.refetch()}
        />
      ) : (
        <Skeleton />
      );
    }
    if (editions.length === 0) {
      return (
        <EmptyState
          title="No editions yet"
          description="A new edition opens as a draft campaign. Nothing is sent until you send it."
        />
      );
    }
    return (
      <>
        <CampaignsTable campaigns={editions} />
        {editions.length >= EDITION_LIMIT ? (
          <p className="mt-3 text-xs text-text-3">
            Showing the latest {EDITION_LIMIT} editions.
          </p>
        ) : null}
      </>
    );
  }

  return (
    <>
      <PageHeader
        className="flex-wrap"
        title={newsletter.name}
        actions={
          canEdit ? (
            <div className="flex items-center gap-2">
              <DropdownMenu
                aria-label="More actions"
                trigger={<Ellipsis className="size-4" aria-hidden />}
                items={[
                  {
                    label: "Delete newsletter",
                    destructive: true,
                    onSelect: () => setDeleteOpen(true),
                  },
                ]}
              />
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                Edit
              </Button>
              <Button
                variant="primary"
                loading={createEdition.isPending}
                onClick={() =>
                  createEdition.mutate(newsletter.id, {
                    onSuccess: ({ id }) =>
                      router.push(`/${workspace.slug}/campaigns/${id}`),
                  })
                }
              >
                New edition
              </Button>
            </div>
          ) : null
        }
      />

      <FeatureLock
        locked={locked}
        orgId={workspace.organizationId}
        title="Newsletters are locked"
        description="Subscribe to create and send newsletters. Templates remain available in template access mode."
      >
        <div className="flex flex-col gap-5">
          {isTemplateArchived ? (
            <Alert tone="warning" title="The template is archived">
              Choose another template before you create an edition.
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Settings</CardTitle>
            </CardHeader>
            <CardBody>
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
                {settings.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-text-3">{label}</dt>
                    <dd className="min-w-0 break-words text-text">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>

          <section
            aria-labelledby="editions-heading"
            aria-busy={editionsQuery.isFetching}
          >
            <h2
              id="editions-heading"
              className="mb-3 text-lg font-semibold text-text"
            >
              Editions
            </h2>
            {renderEditions()}
          </section>
        </div>
      </FeatureLock>

      {editOpen ? (
        <NewsletterModal
          newsletter={newsletter}
          onClose={() => setEditOpen(false)}
        />
      ) : null}
      <ConfirmModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this newsletter?"
        description={`"${newsletter.name}" will be removed. This cannot be undone. Its editions stay in Campaigns.`}
        confirmLabel="Delete newsletter"
        variant="danger"
        isPending={remove.isPending}
        onConfirm={() =>
          remove.mutate(newsletter.id, {
            onSuccess: () =>
              router.push(`/${workspace.slug}/campaigns/newsletters`),
          })
        }
      />
    </>
  );
}
