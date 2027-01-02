// Add only owner-confirmed public URLs. Sharing an article does not require a brand profile.
type Channel = "LinkedIn" | "X" | "Instagram" | "Facebook" | "YouTube";
export const socialProfiles: readonly { label: Channel; href: string }[] = [
  { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61598159620990" },
];
