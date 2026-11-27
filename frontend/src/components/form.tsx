/**
 * TanStack Form, wired to shadcn/ui. Every form in the app is a `useAppForm` (see
 * AGENTS.md, "Forms"): values, validation (zod schemas in `validators`), touched and
 * submitting state live in the form, and each field renders through one of the field
 * components below, so labels, hints, errors and `aria-invalid` look and behave the same.
 *
 *   const form = useAppForm({
 *     defaultValues: { email: "" },
 *     validators: { onSubmit: z.object({ email: z.email("Email tidak valid.") }) },
 *     onSubmit: async ({ value }) => { await save.mutateAsync({ body: value }) },
 *   });
 *   <form noValidate onSubmit={submitHandler(form)}>
 *     <form.AppField name="email">{(f) => <f.TextField label="Email" required />}</form.AppField>
 *     <form.AppForm><form.SubmitButton>Simpan</form.SubmitButton></form.AppForm>
 *   </form>
 *
 * A control without a field component here (a picker, a list of checkboxes) uses
 * `<form.AppField name>{(field) => ...}</form.AppField>` with `field.state.value` /
 * `field.handleChange` and `<FieldErrors />` under it. (Not plain `form.Field`: only
 * `AppField` provides the field context that `FieldErrors` reads.)
 */
import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import type { ComponentProps, FormEvent, ReactNode } from "react";

import { DateTimePicker } from "@/components/date-time-picker";
import { FieldLabel } from "@/components/field-label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts();

/** `onSubmit` for a `<form>`: no page reload, then TanStack's validate-and-submit. */
export function submitHandler(form: { handleSubmit: () => Promise<void> }) {
  return (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void form.handleSubmit();
  };
}

/** The field's errors (zod issues or strings), shown once it was touched or a submit was tried. */
function useFieldErrors() {
  const field = useFieldContext<unknown>();
  const { errors, isTouched } = field.state.meta;
  const shown = errors.length > 0 && (isTouched || field.form.state.submissionAttempts > 0);
  return {
    invalid: shown,
    errors: shown
      ? errors.map((e) => (typeof e === "string" ? { message: e } : (e as { message?: string } | undefined)))
      : [],
  };
}

/** Error text under a hand-built control inside `<form.Field>` / `<form.AppField>`. */
export function FieldErrors() {
  const { errors } = useFieldErrors();
  return <FieldError errors={errors} />;
}

type Common = {
  label: string;
  /** Under the control: what to enter, in plain words. */
  description?: ReactNode;
  /** A `(?)` tooltip on the label. */
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

/** Label, control, description and errors, stacked. */
function FieldShell({
  id,
  label,
  description,
  hint,
  required,
  className,
  children,
}: Common & { id: string; children: ReactNode }) {
  const { invalid, errors } = useFieldErrors();
  return (
    <Field data-invalid={invalid || undefined} className={cn("gap-1.5", className)}>
      <FieldLabel htmlFor={id} hint={hint} required={required}>
        {label}
      </FieldLabel>
      {children}
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={errors} />
    </Field>
  );
}

function TextField({
  type = "text",
  placeholder,
  autoComplete,
  maxLength,
  inputMode,
  autoFocus,
  ...common
}: Common &
  Pick<ComponentProps<"input">, "type" | "placeholder" | "autoComplete" | "maxLength" | "inputMode" | "autoFocus">) {
  const field = useFieldContext<string>();
  const { invalid } = useFieldErrors();
  const id = `field-${field.name}`;
  return (
    <FieldShell id={id} {...common}>
      <Input
        id={id}
        name={field.name}
        type={type}
        value={field.state.value ?? ""}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        disabled={common.disabled}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={maxLength}
        inputMode={inputMode}
        autoFocus={autoFocus}
      />
    </FieldShell>
  );
}

function NumberField({ min, max, step, placeholder, ...common }: Common & Pick<ComponentProps<"input">, "min" | "max" | "step" | "placeholder">) {
  const field = useFieldContext<number>();
  const { invalid } = useFieldErrors();
  const id = `field-${field.name}`;
  return (
    <FieldShell id={id} {...common}>
      <Input
        id={id}
        name={field.name}
        type="number"
        value={Number.isFinite(field.state.value) ? field.state.value : ""}
        onChange={(e) => field.handleChange(e.target.valueAsNumber)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        disabled={common.disabled}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
      />
    </FieldShell>
  );
}

function TextareaField({ rows = 3, placeholder, maxLength, ...common }: Common & Pick<ComponentProps<"textarea">, "rows" | "placeholder" | "maxLength">) {
  const field = useFieldContext<string>();
  const { invalid } = useFieldErrors();
  const id = `field-${field.name}`;
  return (
    <FieldShell id={id} {...common}>
      <Textarea
        id={id}
        name={field.name}
        rows={rows}
        value={field.state.value ?? ""}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
        disabled={common.disabled}
        placeholder={placeholder}
        maxLength={maxLength}
      />
    </FieldShell>
  );
}

function SelectField({
  options,
  placeholder,
  ...common
}: Common & { options: { value: string; label: string }[]; placeholder?: string }) {
  const field = useFieldContext<string>();
  const { invalid } = useFieldErrors();
  const id = `field-${field.name}`;
  return (
    <FieldShell id={id} {...common}>
      <Select
        value={field.state.value ?? ""}
        onValueChange={(v) => {
          field.handleChange(v);
          field.handleBlur();
        }}
        disabled={common.disabled}
      >
        <SelectTrigger id={id} aria-invalid={invalid} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

function DateTimeField({ placeholder, ...common }: Common & { placeholder?: string }) {
  const field = useFieldContext<string>();
  const id = `field-${field.name}`;
  return (
    <FieldShell id={id} {...common}>
      <DateTimePicker
        id={id}
        value={field.state.value ?? ""}
        onChange={(v) => {
          field.handleChange(v);
          field.handleBlur();
        }}
        placeholder={placeholder}
      />
    </FieldShell>
  );
}

/** A switch with its label beside it; `description` sits under the label. */
function SwitchField({ label, description, disabled, className }: Omit<Common, "required" | "hint">) {
  const field = useFieldContext<boolean>();
  const id = `field-${field.name}`;
  return (
    <Field orientation="horizontal" className={cn("items-start justify-between gap-4", className)}>
      <div className="grid gap-1">
        <Label htmlFor={id}>{label}</Label>
        {description && <FieldDescription>{description}</FieldDescription>}
      </div>
      <Switch
        id={id}
        checked={field.state.value}
        onCheckedChange={(v) => {
          field.handleChange(v);
          field.handleBlur();
        }}
        disabled={disabled}
      />
    </Field>
  );
}

/** A checkbox with its label beside it. */
function CheckboxField({ label, description, disabled, className }: Omit<Common, "required" | "hint">) {
  const field = useFieldContext<boolean>();
  const id = `field-${field.name}`;
  return (
    <Field orientation="horizontal" className={cn("items-start gap-3", className)}>
      <Checkbox
        id={id}
        checked={field.state.value}
        onCheckedChange={(v) => {
          field.handleChange(v === true);
          field.handleBlur();
        }}
        disabled={disabled}
      />
      <div className="grid gap-1">
        <Label htmlFor={id} className="font-normal">
          {label}
        </Label>
        {description && <FieldDescription>{description}</FieldDescription>}
      </div>
    </Field>
  );
}

/** Submit for the surrounding `<form.AppForm>`: disabled while submitting (and when `disabled`). */
function SubmitButton({ children, disabled, ...props }: Omit<ComponentProps<typeof Button>, "type">) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(s) => s.isSubmitting}>
      {(isSubmitting) => (
        <Button type="submit" disabled={disabled || isSubmitting} {...props}>
          {children}
        </Button>
      )}
    </form.Subscribe>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    NumberField,
    TextareaField,
    SelectField,
    DateTimeField,
    SwitchField,
    CheckboxField,
  },
  formComponents: { SubmitButton },
});
