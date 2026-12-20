/**
 * Light theme for the /sign-in and /sign-up pages only. The dark `clerkTheme`
 * on ClerkProvider still styles the account menu inside the dashboard.
 *
 * Clerk applies both themes here, so every element the dark theme styles is
 * listed again, as style objects rather than utility classes.
 */
const TEXT = "#18181b";
const MUTED = "#52525b";
const BORDER = "#8a8a93";
const PRIMARY = "#4f46e5";
const PRIMARY_HOVER = "#4338ca";
const DANGER = "#b91c1c";

const surface = { background: "#ffffff", color: TEXT, borderRadius: "0.625rem" } as const;

// Clerk draws borders and focus rings as box shadows; "&&" outranks its own rules.
const outline = (color: string) => ({ border: `1px solid ${color}`, boxShadow: "none" });
const ring = "0 0 0 3px rgba(79, 70, 229, 0.3)";

const secondaryButton = { ...surface, "&&": outline(BORDER), fontWeight: 600, "&:hover": { background: "#f4f4f5" }, "&&:focus-visible": { boxShadow: ring } } as const;

const field = {
  ...surface,
  "&&": outline(BORDER),
  "&::placeholder": { color: "#6b6b74" },
  "&&:hover": { borderColor: TEXT },
  // !important: Clerk repeats its grey focus ring at a higher specificity.
  "&:focus": { borderColor: `${PRIMARY} !important`, boxShadow: `${ring} !important`, outline: "none" },
} as const;

const link = { color: PRIMARY, fontWeight: 600, filter: "none", "&:hover": { color: PRIMARY_HOVER, textDecoration: "underline" } } as const;

export const clerkAuthTheme = {
  variables: {
    colorPrimary: PRIMARY,
    colorPrimaryForeground: "#ffffff",
    colorBackground: "#ffffff",
    colorForeground: TEXT,
    colorMutedForeground: MUTED,
    colorMuted: "#f4f4f5",
    colorNeutral: TEXT,
    colorInput: "#ffffff",
    colorInputForeground: TEXT,
    colorDanger: DANGER,
    colorSuccess: "#047857",
    colorWarning: "#92400e",
    borderRadius: "0.625rem",
  },
  elements: {
    cardBox: { width: "100%", maxWidth: "25rem", border: "1px solid #e4e4e7", boxShadow: "0 12px 32px -12px rgba(24, 24, 27, 0.18)" },
    card: { background: "#ffffff", border: "none", boxShadow: "none", backdropFilter: "none", width: "100%" },
    headerTitle: { color: TEXT, fontSize: "1.5rem", fontWeight: 700, filter: "none" },
    headerSubtitle: { color: MUTED },
    socialButtonsBlockButton: secondaryButton,
    socialButtonsBlockButtonText: { color: TEXT, fontWeight: 600 },
    dividerLine: { background: "#e4e4e7" },
    dividerText: { color: MUTED },
    formFieldLabel: { color: TEXT, fontWeight: 600 },
    formFieldInput: field,
    formButtonPrimary: {
      background: PRIMARY,
      color: "#ffffff",
      boxShadow: "none",
      transform: "none",
      fontWeight: 600,
      "&:hover": { background: PRIMARY_HOVER, transform: "none", boxShadow: "none" },
      "&&:focus-visible": { boxShadow: ring },
    },
    footer: { background: "#fafafa" },
    footerActionText: { color: MUTED },
    footerActionLink: link,
    identityPreview: { ...surface, background: "#fafafa", "&&": outline("#d4d4d8") },
    identityPreviewText: { color: TEXT, filter: "none" },
    identityPreviewEditButton: link,
    otpCodeFieldInput: { ...field, color: TEXT, fontSize: "1.25rem", fontWeight: 700, width: "2.5rem", height: "3rem" },
    otpCodeFieldInputs: { gap: "0.5rem", justifyContent: "center" },
    formResendCodeLink: link,
    alternativeMethodsBlockButton: secondaryButton,
    backLink: link,
    formFieldWarningText: { color: "#92400e" },
    formFieldErrorText: { color: DANGER },
    formFieldHintText: { color: MUTED },
  },
};
