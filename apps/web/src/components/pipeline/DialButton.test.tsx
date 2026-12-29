import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DialButton } from "./DialButton";

describe("DialButton", () => {
  it("is enabled for a valid number", () => {
    render(<DialButton name="Alpha" phone="9123456789" />);
    expect(screen.getByRole("button", { name: "Dial Alpha" })).toBeEnabled();
  });

  it("is disabled without a number", () => {
    render(<DialButton name="Beta" phone={null} />);
    expect(screen.getByRole("button", { name: "Dial Beta" })).toBeDisabled();
  });
});
