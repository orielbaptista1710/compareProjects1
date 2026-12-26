import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import PropertyGallery from "../PropertyGallery";
import { fallbackImg } from "../../../../../utils/propertyHelpers";

vi.mock("../PropertyLightbox", () => ({
  default: ({ media, initialIndex }) => <div data-testid="lightbox">{media[initialIndex]}</div>,
}));

const photo = (n) => ({ url: `https://example.com/${n}.jpg` });

describe("PropertyGallery", () => {
  it("opens the photo that was clicked", async () => {
    render(<PropertyGallery coverImage={photo(1)} galleryImages={[photo(2), photo(3), photo(4)]} />);
    expect(screen.getByText("View all 4 photos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open gallery image 3" }));
    expect(await screen.findByTestId("lightbox")).toHaveTextContent("https://example.com/3.jpg");
  });

  it("matches thumbnails to photos when there is no cover image", async () => {
    render(<PropertyGallery galleryImages={[photo(2), photo(3)]} />);
    expect(screen.getByAltText("Main property view")).toHaveAttribute("src", photo(2).url);
    fireEvent.click(screen.getByRole("button", { name: "Open gallery image 2" }));
    expect(await screen.findByTestId("lightbox")).toHaveTextContent("https://example.com/3.jpg");
  });

  it("shows the placeholder when there are no photos or one fails", () => {
    const { unmount } = render(<PropertyGallery />);
    expect(screen.getByRole("img").src).toContain(fallbackImg);
    unmount();
    render(<PropertyGallery coverImage={photo(1)} />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("img").src).toContain(fallbackImg);
  });
});
