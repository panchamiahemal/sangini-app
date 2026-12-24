import type { LanguageCode, ToneMode, UserProfile } from "@/types/sangini";

export interface CompleteOnboardingParams {
  name: string;
  city: string;
  language?: LanguageCode;
  tone?: ToneMode;
}

/**
 * Pure onboarding state transition.
 * Never fabricates fictional personal identity values (no "Meera Patel" / "Jetpur" defaults).
 * Trims supplied name/city while keeping blank values blank.
 * Preserves Gujarati ("gu") as the default language for new users when omitted.
 */
export function applyOnboardingProfile(
  existing: UserProfile,
  params: CompleteOnboardingParams
): UserProfile {
  return {
    ...existing,
    name: params.name.trim(),
    city: params.city.trim(),
    language: params.language ?? existing.language ?? "gu",
    tone: params.tone ?? existing.tone ?? "saheli",
    onboarded: true,
  };
}
