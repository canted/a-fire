import { ObjectIdentity } from "../../components/ObjectIdentity";
import { useRef } from "react";
import { Checkbox } from "../../components/Checkbox";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import type { useProjects } from "../../hooks/useProjects";
import { layout } from "../../styles/layout";
import { useHomeListTreatment } from "../home/homeProjectStyles";
import { ProjectIcon } from "./ProjectIcon";

/** One owned-project listing for choosing a source or a destination. */
export function ProjectSelectionList({
  projects,
  selected,
  onSelect,
  disabled = false,
  presentation = "navigation",
  includeCollaborators = false,
}: {
  projects: ReturnType<typeof useProjects>;
  selected?: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
  presentation?: "navigation" | "single-choice";
  includeCollaborators?: boolean;
}) {
  const appearance = useHomeListTreatment();
  const choices =
    projects.data?.projects.filter(
      (item) =>
        item.viewer_participation === "owner" ||
        (includeCollaborators && item.viewer_participation === "accepted"),
    ) ?? [];
  const choiceRefs = useRef<Array<View | null>>([]);
  const List = presentation === "single-choice" ? ScrollView : View;
  return (
    <>
      {projects.isLoading && !projects.data && (
        <ActivityIndicator accessibilityLabel="Loading projects" />
      )}
      {projects.error && (
        <Button onPress={() => void projects.mutate().catch(() => {})}>
          Retry projects
        </Button>
      )}
      <List
        style={
          presentation === "single-choice" ? styles.choiceList : appearance.list
        }
        accessibilityRole={
          presentation === "single-choice" ? "radiogroup" : undefined
        }
        accessibilityLabel={
          presentation === "single-choice" ? "Choose one Project" : undefined
        }
      >
        {!projects.error &&
          choices.map((item, index) =>
            presentation === "single-choice" ? (
              <Checkbox
                key={item.id}
                ref={(node) => {
                  choiceRefs.current[index] = node;
                }}
                label={item.name}
                accessibilityRole="radio"
                checked={selected === String(item.id)}
                disabled={disabled}
                style={[appearance.row, styles.choiceRow]}
                onChange={() => onSelect(String(item.id))}
                onKeyDown={(event) => {
                  const key = event.nativeEvent.key;
                  if (
                    !disabled &&
                    [
                      "ArrowLeft",
                      "ArrowUp",
                      "ArrowRight",
                      "ArrowDown",
                    ].includes(key)
                  ) {
                    event.preventDefault();
                    const next =
                      (index +
                        (key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1) +
                        choices.length) %
                      choices.length;
                    onSelect(String(choices[next].id));
                    choiceRefs.current[next]?.focus();
                  }
                }}
              >
                <ObjectIdentity
                  icon={(iconSize) => (
                    <ProjectIcon
                      size={iconSize}
                      name={item.name}
                      imageUrl={item.icon_url}
                      symbol={item.icon_symbol}
                      themeColor={item.icon_color}
                    />
                  )}
                  style={layout.grow}
                >
                  {item.name}
                </ObjectIdentity>
              </Checkbox>
            ) : (
              <Button
                key={item.id}
                emphasis="ghost"
                disabled={disabled}
                selected={selected === String(item.id)}
                style={appearance.row}
                onPress={() => onSelect(String(item.id))}
              >
                <ObjectIdentity
                  icon={(iconSize) => (
                    <ProjectIcon
                      name={item.name}
                      imageUrl={item.icon_url}
                      symbol={item.icon_symbol}
                      themeColor={item.icon_color}
                      size={iconSize}
                    />
                  )}
                  style={layout.grow}
                >
                  {item.name}
                </ObjectIdentity>
                <Icon
                  name={
                    selected === String(item.id) ? "checkBold" : "caretRight"
                  }
                  size={16}
                />
              </Button>
            ),
          )}
      </List>
      {projects.hasMore && (
        <Button
          disabled={disabled || projects.isValidating}
          onPress={() => void projects.loadMore().catch(() => {})}
        >
          Load more projects
        </Button>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  choiceList: { maxHeight: 44 * 5.5, flexGrow: 0 },
  choiceRow: { borderBottomWidth: 0, borderRadius: 0, minHeight: 44 },
});
