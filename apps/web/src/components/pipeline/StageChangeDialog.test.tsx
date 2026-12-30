import { transitionStageSchema } from "@aivi/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { StageChangeDialog } from "./StageChangeDialog";

it.each([
  ["without seconds", "2027-01-05T15:30", "2027-01-05T10:00:00.000Z"],
  ["with seconds", "2027-01-05T15:30:45", "2027-01-05T10:00:45.000Z"]
])("sends a valid demo time when the browser gives one %s", (_case, typed, expected) => {
  const onConfirm = vi.fn();
  render(
    <StageChangeDialog
      leadName="Lead 1"
      workspace="campus"
      toStage={5}
      saving={false}
      onConfirm={onConfirm}
      onCancel={() => {}}
    />
  );
  fireEvent.change(screen.getByLabelText("Demo date and time (Indian time)"), { target: { value: typed } });
  fireEvent.click(screen.getByRole("button", { name: "Move lead" }));

  expect(onConfirm).toHaveBeenCalledOnce();
  const details = onConfirm.mock.calls[0]![0] as { demo_scheduled_at: string };
  // The same check the server runs.
  expect(transitionStageSchema.safeParse({ version: 1, to_stage: 5, ...details }).success).toBe(true);
  // Compare the moment, because browsers write seconds in different ways.
  expect(new Date(details.demo_scheduled_at).toISOString()).toBe(expected);
});
