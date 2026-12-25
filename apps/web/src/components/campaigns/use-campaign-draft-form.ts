import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import {
  campaignFormSchema,
  type CampaignDetailData,
  type CampaignFormValues,
} from "@repo/shared";
import { useUpdateCampaign } from "@/lib/campaigns/campaign-hooks";
import {
  areCampaignValuesEqual,
  buildCampaignUpdate,
  campaignFormValues,
  countDirtyCampaignFields,
  savedCampaignValues,
} from "./campaign-form";

export function useCampaignDraftForm(campaign: CampaignDetailData) {
  // React Hook Form mutates dirtyFields in place, so compiled code would keep an old dirty count.
  "use no memo";

  const update = useUpdateCampaign(campaign.id);
  const serverValues = campaignFormValues(campaign);
  const form = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: serverValues,
    values: serverValues,
    resetOptions: { keepDirtyValues: true },
  });
  const {
    control,
    handleSubmit,
    reset,
    getValues,
    formState: { dirtyFields },
  } = form;
  const values = { ...serverValues, ...useWatch({ control }) };
  const dirtyCount = countDirtyCampaignFields(dirtyFields);

  /** Resolves to false when the form is invalid or the request fails. */
  async function save(): Promise<boolean> {
    let isSaved = false;

    await handleSubmit(async (submittedValues) => {
      const input = buildCampaignUpdate(campaign, submittedValues);
      const submitted = { ...getValues() };

      if (input) {
        try {
          await update.mutateAsync(input);
        } catch {
          return;
        }
      }

      reset(savedCampaignValues(submittedValues), {
        keepDirtyValues: !areCampaignValuesEqual(getValues(), submitted),
      });
      isSaved = true;
    })();

    return isSaved;
  }

  function discard() {
    reset(serverValues, { keepDirtyValues: false });
  }

  return {
    form,
    values,
    dirtyCount,
    isSaving: update.isPending,
    save,
    discard,
  };
}
