import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeSwitch } from "@/components/theme-switch";
import { THEME_COOKIE } from "@/lib/design/theme";

afterEach(() => {
  document.cookie = `${THEME_COOKIE}=; path=/; max-age=0`;
  document.documentElement.removeAttribute("data-theme");
});

describe("ThemeSwitch", () => {
  it("flips between the sun and the moon and remembers the pick in a cookie", async () => {
    const user = userEvent.setup();
    document.documentElement.setAttribute("data-theme", "daylight");
    render(<ThemeSwitch />);
    await user.click(screen.getByRole("button", { name: /switch to moonlight/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("moonlight");
    expect(document.cookie).toContain(`${THEME_COOKIE}=moonlight`);
    await user.click(screen.getByRole("button", { name: /switch to daylight/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("daylight");
    expect(screen.queryByRole("option")).toBeNull();
  });
});
