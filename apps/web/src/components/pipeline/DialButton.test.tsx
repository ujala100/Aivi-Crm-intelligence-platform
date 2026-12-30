import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DialButton } from "./DialButton";

const button = (name: string) => screen.getByRole("button", { name: `Dial ${name}` });

describe("DialButton", () => {
  it("is enabled for one or two valid numbers", () => {
    render(<DialButton name="Alpha" phone="9123456789" />);
    render(<DialButton name="Beta" phone="9123456789 9876543210" />);
    expect(button("Alpha")).toBeEnabled();
    expect(button("Beta")).toBeEnabled();
  });

  it("is disabled for missing, split or too long numbers", () => {
    render(<DialButton name="Gamma" phone={null} />);
    render(<DialButton name="Delta" phone="12345 / 67890" />);
    render(<DialButton name="Epsilon" phone="1234567890123456" />);
    expect(button("Gamma")).toBeDisabled();
    expect(button("Delta")).toBeDisabled();
    expect(button("Epsilon")).toBeDisabled();
  });

  it("does not pass the click to its parent", () => {
    const onParentClick = vi.fn();
    render(
      <div onClick={onParentClick}>
        <DialButton name="Zeta" phone="9123456789" />
      </div>
    );
    fireEvent.click(button("Zeta"));
    expect(onParentClick).not.toHaveBeenCalled();
  });
});
