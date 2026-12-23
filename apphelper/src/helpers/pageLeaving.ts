let leaving = false;

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { leaving = true; });
  window.addEventListener("pageshow", () => { leaving = false; });
}

// The browser cancels requests in flight when the page is left, and each one rejects with "Failed to fetch".
export const isPageLeaving = () => leaving;
