export function mapValueToRecordValue(baseType, value) {
  if (value === null || value === undefined || value === '') {
    return {
      valueText: null,
      valueNumber: null,
      valueBool: null,
      valueDate: null,
      valueDatetime: null,
      valueJson: null
    };
  }

  switch (baseType) {
    case 'string':
    case 'text':
      return { valueText: String(value) };
    case 'integer':
    case 'decimal':
      return { valueNumber: Number(value) };
    case 'boolean':
      return { valueBool: value === true || value === 'true' };
    case 'date':
      return { valueDate: new Date(value) };
    case 'datetime':
      return { valueDatetime: new Date(value) };
    default:
      return { valueJson: value };
  }
}

export function normalizeRecordValues(record, fields) {
  const values = {};
  for (const field of fields) {
    const value = record.values.find((item) => item.fieldId === field.id);
    values[field.name] = value
      ? value.valueText ?? value.valueNumber ?? value.valueBool ?? value.valueDate ?? value.valueDatetime ?? value.valueJson
      : null;
  }
  return values;
}

export function validateFieldValue(field, type, value) {
  if (field.isRequired && (value === null || value === undefined || value === '')) {
    return `${field.label} is required`;
  }
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const config = type.configJson || {};
  if (config.regex) {
    const regex = new RegExp(config.regex);
    if (!regex.test(String(value))) {
      return `${field.label} is invalid`;
    }
  }
  if (config.enum && Array.isArray(config.enum)) {
    if (!config.enum.includes(value)) {
      return `${field.label} must be one of ${config.enum.join(', ')}`;
    }
  }
  if (typeof config.min === 'number' && Number(value) < config.min) {
    return `${field.label} must be >= ${config.min}`;
  }
  if (typeof config.max === 'number' && Number(value) > config.max) {
    return `${field.label} must be <= ${config.max}`;
  }
  return null;
}
