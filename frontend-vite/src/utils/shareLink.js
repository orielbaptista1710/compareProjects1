import toast from "react-hot-toast";

// Opens the device's share sheet, or copies the link where there is none.
export default async function shareLink({ title, url }) {
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copied to clipboard");
  } catch (err) {
    if (err?.name === "AbortError") return; // closed the share sheet
    toast.error("Couldn't share the link. Copy it from the address bar.");
  }
}
