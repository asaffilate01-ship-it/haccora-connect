// Add only owner-confirmed public URLs. Sharing an article does not require a brand profile.
type Channel = "LinkedIn" | "X" | "Instagram" | "Facebook" | "YouTube";
export const socialProfiles: readonly { label: Channel; href: string }[] = [];
