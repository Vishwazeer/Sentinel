"use client";

import { Card, CardHeader } from "@/components/ui/Card";
import { Kbd } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/PageHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { usePreferences, type Density, type Theme } from "@/components/shell/Preferences";
import styles from "./SettingsView.module.css";

const SHORTCUTS: { keys: string[][]; action: string }[] = [
  { keys: [["/"]], action: "Focus search (jobs table) or Ask Sentinel" },
  { keys: [["Ctrl", "K"], ["⌘", "K"]], action: "Open the command palette" },
  { keys: [["g", "o"]], action: "Go to overview" },
  { keys: [["g", "j"]], action: "Go to backup jobs" },
  { keys: [["g", "a"]], action: "Go to anomalies" },
  { keys: [["g", "s"]], action: "Go to settings" },
  { keys: [["↑"], ["↓"]], action: "Move through palette results; arrow keys also step through the trend chart" },
  { keys: [["Enter"]], action: "Run the highlighted command or submit a question" },
  { keys: [["Esc"]], action: "Close the drawer, palette, menu or Ask panel" },
];

export function SettingsView() {
  const { theme, setTheme, density, setDensity } = usePreferences();
  return (
    <>
      <PageHeader title="Settings" description="Preferences are stored in this browser only." />
      <div className={styles.grid}>
        <Card>
          <CardHeader title="Appearance" />
          <div className={styles.rows}>
            <div className={styles.row}>
              <div>
                <p className={styles.label}>Theme</p>
                <p className={styles.help}>Dark is the default for operations rooms. Light suits bright offices and printouts.</p>
              </div>
              <SegmentedControl<Theme>
                label="Theme"
                options={[
                  { value: "dark", label: "Dark" },
                  { value: "light", label: "Light" },
                ]}
                value={theme}
                onChange={setTheme}
              />
            </div>
            <div className={styles.row}>
              <div>
                <p className={styles.label}>Density</p>
                <p className={styles.help}>Compact shows about 25% more job rows on screen.</p>
              </div>
              <SegmentedControl<Density>
                label="Density"
                options={[
                  { value: "comfortable", label: "Comfortable" },
                  { value: "compact", label: "Compact" },
                ]}
                value={density}
                onChange={setDensity}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Keyboard shortcuts" description="Shortcuts are ignored while you type in a field." />
          <table className={styles.shortcuts}>
            <tbody>
              {SHORTCUTS.map((s) => (
                <tr key={s.action}>
                  <td>
                    {s.keys.map((combo, i) => (
                      <span key={i} className={styles.combo}>
                        {i > 0 ? <span className="faint"> or </span> : null}
                        {combo.map((k) => (
                          <Kbd key={k}>{k}</Kbd>
                        ))}
                      </span>
                    ))}
                  </td>
                  <td>{s.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <CardHeader title="Ask Sentinel" />
          <p className={styles.body}>
            Questions are turned into a job filter on the server. With no API key configured, a deterministic rule-based parser handles them. If{" "}
            <code className="mono">GROQ_API_KEY</code> or <code className="mono">GEMINI_API_KEY</code> is set, a language model drafts the filter first. Either way
            the result is validated against the schema&apos;s enums before it touches the table.
          </p>
        </Card>
      </div>
    </>
  );
}
