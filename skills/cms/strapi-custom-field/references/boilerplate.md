# Custom Field React Component Templates

Starter templates for the custom field React input component, organized by field type. Pick the one matching the user's chosen type.

## String Field Component

For `type: "string"` — colors, codes, short text values.

```typescript
import { Field, TextInput } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: string; type: string } }) => void;
  value?: string;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
  placeholder?: { defaultMessage: string };
}

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value = "",
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
  placeholder,
}: {{COMPONENT_NAME}}Props) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      target: { name, value: e.target.value, type: "string" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <TextInput
        onChange={handleChange}
        value={value ?? ""}
        placeholder={placeholder?.defaultMessage}
        disabled={disabled}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## JSON Field Component

For `type: "json"` — complex objects, coordinates, structured data.

```typescript
import { useState, useEffect } from "react";
import { Field, Box, Typography } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Data {
  // Define your JSON data shape here
  [key: string]: any;
}

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: {{COMPONENT_NAME}}Data; type: string } }) => void;
  value?: {{COMPONENT_NAME}}Data;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
}

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value,
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
}: {{COMPONENT_NAME}}Props) => {
  const [data, setData] = useState<{{COMPONENT_NAME}}Data>(value ?? {});

  useEffect(() => {
    if (value) setData(value);
  }, [value]);

  const updateValue = (newData: {{COMPONENT_NAME}}Data) => {
    setData(newData);
    onChange({
      target: { name, value: newData, type: "json" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <Box
        padding={4}
        background="neutral100"
        borderColor="neutral200"
        hasRadius
      >
        <Typography>
          Custom field UI goes here. Build your interactive component.
        </Typography>
      </Box>
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Text Field Component

For `type: "text"` — long text, markdown, formatted content.

```typescript
import { Field, Textarea } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: string; type: string } }) => void;
  value?: string;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
  placeholder?: { defaultMessage: string };
}

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value = "",
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
  placeholder,
}: {{COMPONENT_NAME}}Props) => {
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange({
      target: { name, value: e.target.value, type: "text" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <Textarea
        onChange={handleChange}
        value={value ?? ""}
        placeholder={placeholder?.defaultMessage}
        disabled={disabled}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Integer Field Component

For `type: "integer"` — counts, ratings, scores, numeric values.

**Note:** The admin input is UI only — ranges are not enforced server-side. Add min/max validation via `options.advanced` or content-type validation for production fields.

```typescript
import { Field, NumberInput } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: number | null; type: string } }) => void;
  value?: number | null;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
  placeholder?: { defaultMessage: string };
}

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value,
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
  placeholder,
}: {{COMPONENT_NAME}}Props) => {
  const handleValueChange = (newValue?: number) => {
    // The field is stored as an integer, so a fractional value would be
    // truncated (or rejected) server-side. Round here so what the editor sees
    // is what gets persisted.
    const next =
      newValue === undefined || Number.isNaN(newValue)
        ? null
        : Math.round(newValue);

    onChange({
      target: { name, value: next, type: "integer" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <NumberInput
        onValueChange={handleValueChange}
        value={value ?? undefined}
        placeholder={placeholder?.defaultMessage}
        disabled={disabled}
        step={1}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Boolean Field Component

For `type: "boolean"` — toggles, flags, on/off values.

```typescript
import { Field, Toggle } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: boolean; type: string } }) => void;
  value?: boolean | null;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
}

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value,
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
}: {{COMPONENT_NAME}}Props) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      target: { name, value: e.target.checked, type: "boolean" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <Toggle
        onLabel="True"
        offLabel="False"
        checked={value ?? false}
        onChange={handleChange}
        disabled={disabled}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Date Field Component

For `type: "date"` — a calendar date. Store it as `YYYY-MM-DD`, the format Strapi's own Date input writes. Read and write the year, month and day as local values, so the picked day never shifts by one in time zones behind UTC.

```typescript
import { DatePicker, Field } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: string | null; type: string } }) => void;
  value?: string | null;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
}

// "2027-01-14" -> a local Date for that day, or undefined if the value is not a date
const parseDate = (value?: string | null): Date | undefined => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return undefined;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

// A local Date -> "2027-01-14"
const formatDate = (date: Date): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value,
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
}: {{COMPONENT_NAME}}Props) => {
  const handleChange = (date: Date | undefined) => {
    onChange({
      target: { name, value: date ? formatDate(date) : null, type: "date" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <DatePicker
        value={parseDate(value)}
        onChange={handleChange}
        onClear={() => handleChange(undefined)}
        clearLabel="Clear"
        disabled={disabled}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Time Field Component

For `type: "time"` — a time of day. Store it as `HH:mm:ss.SSS`, the format Strapi's own Time input writes. The picker itself works with `HH:mm`.

```typescript
import { Field, TimePicker } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: string | null; type: string } }) => void;
  value?: string | null;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
}

// "09:30:00.000" -> "09:30" for the picker
const toPickerValue = (value?: string | null): string => {
  const match = /^(\d{2}):(\d{2})/.exec(value ?? "");
  return match ? `${match[1]}:${match[2]}` : "";
};

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value,
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
}: {{COMPONENT_NAME}}Props) => {
  const handleChange = (time?: string) => {
    onChange({
      target: { name, value: time ? `${time}:00.000` : null, type: "time" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <TimePicker
        value={toPickerValue(value)}
        onChange={handleChange}
        onClear={() => handleChange(undefined)}
        clearLabel="Clear"
        disabled={disabled}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Datetime Field Component

For `type: "datetime"` — a date and a time. Store it as an ISO 8601 string in UTC (`date.toISOString()`), the format Strapi's own DateTime input writes. The picker shows it in the editor's local time.

```typescript
import { DateTimePicker, Field } from "@strapi/design-system";

interface {{COMPONENT_NAME}}Props {
  name: string;
  onChange: (event: { target: { name: string; value: string | null; type: string } }) => void;
  value?: string | null;
  intlLabel?: { defaultMessage: string };
  required?: boolean;
  attribute?: { type: string; customField: string };
  disabled?: boolean;
  error?: string;
  description?: { defaultMessage: string };
}

// An ISO string -> a Date, or undefined if the value does not parse
const parseDateTime = (value?: string | null): Date | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const {{COMPONENT_NAME}} = ({
  name,
  onChange,
  value,
  intlLabel,
  required = false,
  disabled = false,
  error,
  description,
}: {{COMPONENT_NAME}}Props) => {
  const handleChange = (date: Date | undefined) => {
    onChange({
      target: { name, value: date ? date.toISOString() : null, type: "datetime" },
    });
  };

  return (
    <Field.Root
      name={name}
      error={error}
      hint={description?.defaultMessage}
      required={required}
    >
      <Field.Label>{intlLabel?.defaultMessage ?? "{{FIELD_LABEL}}"}</Field.Label>
      <DateTimePicker
        value={parseDateTime(value)}
        onChange={handleChange}
        onClear={() => handleChange(undefined)}
        clearLabel="Clear"
        disabled={disabled}
      />
      <Field.Hint />
      <Field.Error />
    </Field.Root>
  );
};

export { {{COMPONENT_NAME}} };
```

## Available @strapi/icons

Common icons for custom fields: `PaintBrush`, `PinMap`, `MusicNotes`, `Code`, `Star`, `Eye`, `Globe`, `Calendar`, `Clock`, `Link`, `File`, `Image`, `Play`, `Grid`, `ChartBubble`, `ChartPie`, `Dashboard`, `Earth`, `Feather`, `Heart`, `Key`, `Landscape`, `Lightning`, `Magic`, `Message`, `Monitor`, `PaperPlane`, `Picture`, `Pin`, `PuzzlePiece`, `Shield`, `Spark`, `Trophy`, `User`, `Write`.

Browse all at: https://design-system-git-main-strapijs.vercel.app/
