import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { FilterMenu } from "@/components/ui/FilterMenu";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ErrorBoundary } from "@/components/ui/State";
import { Tabs } from "@/components/ui/Tabs";
import { ToastProvider, useToast } from "@/components/ui/Toast";

describe("Button", () => {
  it("is disabled and busy while loading", () => {
    render(<Button loading>Run backup now</Button>);
    const btn = screen.getByRole("button", { name: "Run backup now" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });
});

describe("StatusBadge", () => {
  it("renders a readable label, not just a colour", () => {
    render(<StatusBadge status="FAILED" />);
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });
});

describe("Chip", () => {
  it("exposes a labelled remove button", async () => {
    const onRemove = vi.fn();
    render(<Chip label="Region" value="Mumbai" onRemove={onRemove} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove Region filter" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });
});

describe("Tabs", () => {
  it("moves selection with arrow keys", async () => {
    render(
      <Tabs
        label="Details"
        items={[
          { id: "a", label: "Snapshots", content: <p>snapshot list</p> },
          { id: "b", label: "SLA policy", content: <p>policy facts</p> },
        ]}
      />,
    );
    const first = screen.getByRole("tab", { name: "Snapshots" });
    expect(first).toHaveAttribute("aria-selected", "true");
    first.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "SLA policy" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("policy facts")).toBeVisible();
  });
});

describe("SegmentedControl", () => {
  function Harness() {
    const [v, setV] = useState<"dark" | "light">("dark");
    return (
      <SegmentedControl
        label="Theme"
        value={v}
        onChange={setV}
        options={[
          { value: "dark", label: "Dark" },
          { value: "light", label: "Light" },
        ]}
      />
    );
  }

  it("behaves like a radio group", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(screen.getByRole("radio", { name: "Light" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "false");
  });
});

describe("FilterMenu", () => {
  it("toggles options and closes on Escape", async () => {
    const onChange = vi.fn();
    render(
      <FilterMenu
        label="Status"
        selected={[]}
        onChange={onChange}
        options={[
          { value: "FAILED", label: "Failed", count: 12 },
          { value: "RUNNING", label: "Running", count: 3 },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /status/i }));
    await userEvent.click(screen.getByRole("checkbox", { name: /failed/i }));
    expect(onChange).toHaveBeenCalledWith(["FAILED"]);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Status filter" })).not.toBeInTheDocument();
  });
});

describe("Toast", () => {
  function Trigger({ onUndo }: { onUndo: () => void }) {
    const { toast } = useToast();
    return <button onClick={() => toast({ title: "Filters applied", action: { label: "Undo", onClick: onUndo } })}>fire</button>;
  }

  it("shows a toast with an action and dismisses after running it", async () => {
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <Trigger onUndo={onUndo} />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByText("fire"));
    expect(screen.getByText("Filters applied")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(screen.queryByText("Filters applied")).not.toBeInTheDocument();
  });

  it("auto-dismisses", () => {
    vi.useFakeTimers();
    function Auto() {
      const { toast } = useToast();
      return <button onClick={() => toast({ title: "Backup started", duration: 1000 })}>go</button>;
    }
    render(
      <ToastProvider>
        <Auto />
      </ToastProvider>,
    );
    act(() => screen.getByText("go").click());
    expect(screen.getByText("Backup started")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1100));
    expect(screen.queryByText("Backup started")).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("ErrorBoundary", () => {
  it("contains a crash and retries", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let shouldThrow = true;
    function Flaky() {
      if (shouldThrow) throw new Error("chart exploded");
      return <p>chart ok</p>;
    }
    render(
      <ErrorBoundary label="Trend chart">
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Trend chart crashed");
    shouldThrow = false;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.getByText("chart ok")).toBeInTheDocument();
    spy.mockRestore();
  });
});
