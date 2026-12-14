export type PlanTier = "FREE_TRIAL" | "PRO" | "STUDIO" | "UNLIMITED";

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  maxPhotosPerProject: number | null; // null = unlimited
  description: string;
  badgeColor: string;
}

export const PLAN_CATALOG: Record<PlanTier, PlanDefinition> = {
  FREE_TRIAL: {
    id: "FREE_TRIAL",
    name: "Free Trial",
    maxPhotosPerProject: 500,
    description: "Up to 500 photographs per wedding project",
    badgeColor: "bg-amber-50 text-amber-800 border-amber-200",
  },
  PRO: {
    id: "PRO",
    name: "Pro Photographer",
    maxPhotosPerProject: 2000,
    description: "Up to 2,000 photographs per wedding project",
    badgeColor: "bg-stone-100 text-stone-800 border-stone-300",
  },
  STUDIO: {
    id: "STUDIO",
    name: "Studio Plan",
    maxPhotosPerProject: 5000,
    description: "Up to 5,000 photographs per wedding project",
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  UNLIMITED: {
    id: "UNLIMITED",
    name: "Unlimited Custom",
    maxPhotosPerProject: null,
    description: "Unlimited photographs per wedding project",
    badgeColor: "bg-yellow-50 text-yellow-900 border-yellow-300",
  },
};

export function getEffectivePhotoLimit(
  plan: string,
  customPhotoLimit?: number | null
): number | null {
  if (typeof customPhotoLimit === "number" && customPhotoLimit > 0) {
    return customPhotoLimit;
  }
  const tier = (plan in PLAN_CATALOG ? plan : "FREE_TRIAL") as PlanTier;
  return PLAN_CATALOG[tier].maxPhotosPerProject;
}

export function getPlanInfo(plan: string): PlanDefinition {
  const tier = (plan in PLAN_CATALOG ? plan : "FREE_TRIAL") as PlanTier;
  return PLAN_CATALOG[tier];
}
