import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react'
import { CaretDown, Check } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../lib/i18n'
import type { AiAgentId } from '../lib/aiAgents'
import { modelOptionsForAgent, type AiAgentModelCatalog, type AiAgentModelOption } from '../lib/aiAgentModels'
import type { AiModelTarget, AiTarget } from '../lib/aiTargets'
import type { AiWorkspaceTargetGroups } from './aiWorkspaceTargetGroups'
import { AiAgentIcon } from './AiAgentIcon'

interface AiTargetModelChoice {
  accessibleLabel: string
  label: string
  modelId: string | null
  searchText: string
  target: AiTarget
  value: string
}

interface AiTargetModelGroup {
  agent?: AiAgentId
  choices: AiTargetModelChoice[]
  id: string
  label: string
}

interface AiTargetModelPickerProps {
  catalog: AiAgentModelCatalog
  catalogReady: boolean
  disabled: boolean
  groups: AiWorkspaceTargetGroups
  locale: AppLocale
  modelOptions: AiAgentModelOption[]
  onRefreshModelCatalog: () => void
  onSelectAgentModel: (agentId: AiAgentId, modelId: string) => void
  onSelectTarget: (targetId: string) => void
  selectedModelId: string
  selectedTarget: AiTarget
  side: 'bottom' | 'top'
}

interface SelectedModelPresentation {
  accessibleLabel: string
  label: string
}

type AgentTarget = Extract<AiTarget, { kind: 'agent' }>

function choiceValue(targetId: string, modelId: string | null): string {
  return JSON.stringify([targetId, modelId])
}

function agentModelGroup(target: AgentTarget, models: AiAgentModelOption[], defaultLabel: string): AiTargetModelGroup {
  return {
    agent: target.agent,
    choices: modelOptionsForAgent(target.agent, models, defaultLabel).map((model) => ({
      accessibleLabel: `${target.label}, ${model.label}`,
      label: model.label,
      modelId: model.id,
      searchText: `${target.label} ${target.shortLabel} ${target.id} ${model.label} ${model.id}`.toLowerCase(),
      target,
      value: choiceValue(target.id, model.id),
    })),
    id: target.id,
    label: target.label,
  }
}

function directModelGroup(id: string, label: string, targets: AiModelTarget[]): AiTargetModelGroup {
  return {
    choices: targets.map((target) => ({
      accessibleLabel: target.label,
      label: target.label,
      modelId: null,
      searchText: `${target.label} ${target.id} ${target.provider.kind} ${target.model.id}`.toLowerCase(),
      target,
      value: choiceValue(target.id, null),
    })),
    id,
    label,
  }
}

function targetModelGroups(
  groups: AiWorkspaceTargetGroups,
  catalog: AiAgentModelCatalog,
  locale: AppLocale,
  selectedTargetId: string,
): AiTargetModelGroup[] {
  const defaultLabel = translate(locale, 'ai.workspace.modelDefault')
  const agentGroups = [...groups.localAgents]
    .sort((left, right) => Number(right.id === selectedTargetId) - Number(left.id === selectedTargetId))
    .map((target) => agentModelGroup(target, catalog[target.agent] ?? [], defaultLabel))
  return [
    ...agentGroups,
    directModelGroup('local-models', translate(locale, 'ai.workspace.targetLocalModels'), groups.localModels),
    directModelGroup('api-models', translate(locale, 'ai.workspace.targetApiModels'), groups.apiModels),
  ].filter((group) => group.choices.length > 0)
}

function filterModelGroups(groups: AiTargetModelGroup[], query: string): AiTargetModelGroup[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return groups

  const terms = normalized.split(/\s+/)
  return groups.map((group) => ({
    ...group,
    choices: group.choices.filter((choice) => terms.every((term) => choice.searchText.includes(term))),
  })).filter((group) => group.choices.length > 0)
}

function selectedModelPresentation(
  locale: AppLocale,
  modelOptions: AiAgentModelOption[],
  selectedModelId: string,
  selectedTarget: AiTarget,
): SelectedModelPresentation {
  if (selectedTarget.kind !== 'agent') {
    return directTargetPresentation(locale, selectedTarget)
  }
  return agentTargetPresentation(locale, modelOptions, selectedModelId, selectedTarget)
}

function directTargetPresentation(locale: AppLocale, target: AiTarget): SelectedModelPresentation {
  return {
    accessibleLabel: `${translate(locale, 'ai.workspace.targetLabel')}: ${target.label}`,
    label: target.shortLabel,
  }
}

function agentTargetPresentation(
  locale: AppLocale,
  modelOptions: AiAgentModelOption[],
  selectedModelId: string,
  selectedTarget: AgentTarget,
): SelectedModelPresentation {
  const selectedModel = modelOptions.find((option) => option.id === selectedModelId)
  const modelLabel = selectedModel?.label ?? translate(locale, 'ai.workspace.modelDefault')
  return {
    accessibleLabel: `${translate(locale, 'ai.workspace.targetLabel')}: ${selectedTarget.label}, ${translate(locale, 'ai.workspace.modelLabel')}: ${modelLabel}`,
    label: selectedModelId ? (selectedModel?.label ?? selectedTarget.shortLabel) : selectedTarget.shortLabel,
  }
}

function AiTargetModelTrigger({
  busy,
  disabled,
  onOpen,
  presentation,
  selectedTarget,
}: {
  busy: boolean
  disabled: boolean
  onOpen: () => void
  presentation: SelectedModelPresentation
  selectedTarget: AiTarget
}) {
  return (
    <PopoverTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="min-w-0 max-w-full shrink justify-start gap-1.5 rounded-full px-2 text-[12px] text-muted-foreground hover:text-foreground"
        disabled={disabled}
        aria-label={presentation.accessibleLabel}
        aria-busy={busy}
        title={presentation.accessibleLabel}
        data-testid="ai-workspace-target-trigger"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          onOpen()
        }}
      >
        {selectedTarget.kind === 'agent' ? <AiAgentIcon agent={selectedTarget.agent} size={14} /> : null}
        <span className="truncate">{presentation.label}</span>
        <CaretDown size={12} className="shrink-0" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
  )
}

function optionId(listboxId: string, value: string): string {
  return `${listboxId}-${encodeURIComponent(value)}`
}

function AiTargetModelList({
  groups,
  highlightedValue,
  label,
  listboxId,
  onSelect,
  selectedValue,
}: {
  groups: AiTargetModelGroup[]
  highlightedValue?: string
  label: string
  listboxId: string
  onSelect: (choice: AiTargetModelChoice) => void
  selectedValue: string
}) {
  return (
    <div id={listboxId} role="listbox" aria-label={label} className="min-h-0 overflow-y-auto overscroll-contain">
      {groups.map((group) => (
        <div
          key={group.id}
          role="group"
          aria-label={group.label}
          className="not-first:mt-1 not-first:border-t not-first:border-border not-first:pt-1"
        >
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm font-medium" aria-hidden="true">
            {group.agent && <AiAgentIcon agent={group.agent} size={16} />}
            {group.label}
          </div>
          {group.choices.map((choice) => (
            <Button
              key={choice.value}
              id={optionId(listboxId, choice.value)}
              type="button"
              variant="ghost"
              size="sm"
              role="option"
              aria-label={choice.accessibleLabel}
              aria-selected={choice.value === selectedValue}
              tabIndex={-1}
              className={cn('h-auto w-full justify-between rounded-sm px-2 py-1.5 text-left font-normal',
                choice.value === highlightedValue && 'bg-accent text-accent-foreground')}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(choice)}
            >
              <span className="truncate" title={choice.label}>{choice.label}</span>
              {choice.value === selectedValue && <Check size={16} aria-hidden="true" />}
            </Button>
          ))}
        </div>
      ))}
    </div>
  )
}

function AiTargetModelSearch({
  groups,
  locale,
  onSelect,
  selectedValue,
}: {
  groups: AiTargetModelGroup[]
  locale: AppLocale
  onSelect: (choice: AiTargetModelChoice) => void
  selectedValue: string
}) {
  const [query, setQuery] = useState('')
  const [highlightedValue, setHighlightedValue] = useState<string | null>(selectedValue)
  const listboxId = useId()
  const visibleGroups = useMemo(() => filterModelGroups(groups, query), [groups, query])
  const choices = useMemo(() => visibleGroups.flatMap((group) => group.choices), [visibleGroups])
  const highlightedIndex = Math.max(0, choices.findIndex((choice) => choice.value === highlightedValue))
  const highlightedChoice = choices[highlightedIndex]
  const activeId = highlightedChoice && optionId(listboxId, highlightedChoice.value)
  const searchLabel = translate(locale, 'noteList.mobileSearchPlaceholder')

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId, visibleGroups])

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (highlightedChoice) onSelect(highlightedChoice)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!highlightedChoice) return
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const nextIndex = (highlightedIndex + direction + choices.length) % choices.length
      setHighlightedValue(choices[nextIndex].value)
    }
  }

  return (
    <>
      <Input
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded="true"
        aria-activedescendant={activeId}
        aria-label={searchLabel}
        placeholder={searchLabel}
        className="mb-1 h-8 shrink-0"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setHighlightedValue(event.target.value.trim() ? null : selectedValue)
        }}
        onKeyDown={handleSearchKeyDown}
      />
      <AiTargetModelList
        groups={visibleGroups}
        highlightedValue={highlightedChoice?.value}
        label={translate(locale, 'ai.workspace.targetLabel')}
        listboxId={listboxId}
        onSelect={onSelect}
        selectedValue={selectedValue}
      />
      {choices.length === 0 && (
        <p role="status" className="px-2 py-1.5 text-sm text-muted-foreground">
          {translate(locale, 'noteList.noResults')}
        </p>
      )}
    </>
  )
}

export function AiTargetModelPicker(options: AiTargetModelPickerProps) {
  const {
    catalog,
    catalogReady,
    disabled,
    groups,
    locale,
    modelOptions,
    onRefreshModelCatalog,
    onSelectAgentModel,
    onSelectTarget,
    selectedModelId,
    selectedTarget,
    side,
  } = options
  const [open, setOpen] = useState(false)
  const choiceGroups = useMemo(() => targetModelGroups(groups, catalog, locale, selectedTarget.id), [groups, catalog, locale, selectedTarget.id])
  const presentation = selectedModelPresentation(locale, modelOptions, selectedModelId, selectedTarget)
  const selectedValue = choiceValue(selectedTarget.id, selectedTarget.kind === 'agent' ? selectedModelId : null)
  const pickerDisabled = disabled || choiceGroups.length === 0
  if (pickerDisabled && open) setOpen(false)

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen && !open) onRefreshModelCatalog()
  }

  const selectChoice = ({ target, modelId }: AiTargetModelChoice) => {
    setOpen(false)
    if (target.kind === 'agent' && modelId !== null) onSelectAgentModel(target.agent, modelId)
    else onSelectTarget(target.id)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <AiTargetModelTrigger
        busy={!catalogReady}
        disabled={pickerDisabled}
        onOpen={() => handleOpenChange(true)}
        presentation={presentation}
        selectedTarget={selectedTarget}
      />
      <PopoverContent
        align="start"
        side={side}
        aria-label={translate(locale, 'ai.workspace.targetLabel')}
        className="flex max-h-[min(20rem,var(--radix-popover-content-available-height))] w-max min-w-[min(220px,var(--radix-popover-content-available-width))] max-w-[min(340px,var(--radix-popover-content-available-width))] flex-col overflow-hidden p-1"
      >
        <AiTargetModelSearch groups={choiceGroups} locale={locale} onSelect={selectChoice} selectedValue={selectedValue} />
      </PopoverContent>
    </Popover>
  )
}
