// hooks/useHeaderScroll 
import { useEffect, useState } from "react";

export function useHeaderScroll(offset = 10) {
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > offset);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > offset);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [offset]);

  return isScrolled;
}
