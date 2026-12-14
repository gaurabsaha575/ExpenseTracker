/** Link a friend opens to send you a friend request. It works for people who are not logged in yet. */
export function inviteLink(code: string): string {
  return `${window.location.origin}/add-friend/${encodeURIComponent(code)}`;
}

export function inviteMessage(code: string): string {
  return `Add me on SpendWise to split trip expenses and chat. My ID is ${code}.\nTap to send me a friend request: ${inviteLink(code)}`;
}

export function whatsappShareUrl(code: string): string {
  return `https://wa.me/?text=${encodeURIComponent(inviteMessage(code))}`;
}
