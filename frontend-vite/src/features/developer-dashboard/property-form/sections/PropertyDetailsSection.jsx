// SellPropertyFormComponents/property-form/PropertyDetailsSection.jsx
// BHK/bathrooms/balconies/facing radio groups, parking (multi-select),
// furnishing and age of property. Property type lives in Basic information
// and possession status in RERA and possession.

import React, { useCallback } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import {
  FURNISHED_OPTIONS,
  AGE_OF_PROPERTY_OPTIONS,
  BHK_OPTIONS, 
  BATHROOM_OPTIONS,
  BALCONY_OPTIONS,
  FACING_OPTIONS,
  PARKING_OPTIONS,
} from "../../../../assests/constants/propertyFormConstants";
import { useTypeFields } from "../hooks/useTypeFields";

// ── Reusable RadioGroup ────────────────────────────────────────────────────────
const RadioGroup = React.memo(({ name, options, withSuffix = "" }) => {
  const { register, control } = useFormContext();
  const value = useWatch({ control, name });

  return (
    <div className="radio-container" role="radiogroup">
      {options.map((opt) => {
        const optValue = typeof opt === "object" ? opt.value : String(opt);
        const optLabel = typeof opt === "object" ? opt.label : String(opt);
        return (
          <label
            key={optValue}
            className={`radio-label ${value === optValue ? "radio-label--selected" : ""}`}
          >
            <input
              type="radio"
              value={optValue}
              {...register(name)}
            />
            {optLabel}
            {withSuffix && ` ${withSuffix}`}
          </label>
        );
      })}
    </div>
  );
});

// ── MultiCheckboxGroup ─────────────────────────────────────────────────────────
const MultiCheckboxGroup = React.memo(({ name, options }) => {
  const { setValue, getValues, control } = useFormContext();
  const selected = useWatch({ control, name }) || [];

  const toggle = useCallback(
    (val) => {
      const current = getValues(name) || [];
      const updated = current.includes(val)
        ? current.filter((v) => v !== val)
        : [...current, val];
      setValue(name, updated, { shouldValidate: true });
    },
    [name, setValue, getValues]
  );

  return (
    <div className="radio-container">
      {options.map((opt) => {
        const optValue = typeof opt === "object" ? opt.value : String(opt);
        const optLabel = typeof opt === "object" ? opt.label : String(opt);
        return (
          <label
            key={optValue}
            className={`checkbox-label ${selected.includes(optValue) ? "checkbox-label--selected" : ""}`}
          >
            <input
              type="checkbox"
              className="round-check"
              checked={selected.includes(optValue)}
              onChange={() => toggle(optValue)}
            />
            {optLabel}
          </label>
        );
      })}
    </div>
  );
});

// ── Main Section ───────────────────────────────────────────────────────────────
// Fields the chosen property type doesn't have are hidden (useTypeFields).
const PropertyDetailsSection = () => {
  const {
    formState: { errors },
  } = useFormContext();
  const { skips, furnishingRequired } = useTypeFields();

  return (
    <section aria-labelledby="details-section-title" className="form-section">
      <h3 id="details-section-title" className="section-title">
        Property details
      </h3>

      {/* BHK */}
      {!skips("bhk") && (
      <fieldset className="fieldset">
        <legend>BHK Configuration</legend>
        <RadioGroup name="bhk" options={BHK_OPTIONS} withSuffix="BHK" />
        {errors.bhk && (
          <span className="field-error" role="alert">{errors.bhk.message}</span>
        )}
      </fieldset>
      )}

      {/* Bathrooms */}
      {!skips("bathrooms") && (
      <fieldset className="fieldset">
        <legend>Bathrooms</legend>
        <RadioGroup name="bathrooms" options={BATHROOM_OPTIONS} />
      </fieldset>
      )}

      {/* Balconies */}
      {!skips("balconies") && (
      <fieldset className="fieldset">
        <legend>Balconies</legend>
        <RadioGroup name="balconies" options={BALCONY_OPTIONS} />
      </fieldset>
      )}

      {/* Facing */}
      <fieldset className="fieldset">
        <legend>Facing</legend>
        <RadioGroup name="facing" options={FACING_OPTIONS} />
      </fieldset>

      {/* Parking — multi-select maps to schema field "parkings" */}
      <fieldset className="fieldset">
        <legend>Parking</legend>
        <MultiCheckboxGroup name="parkings" options={PARKING_OPTIONS} />
      </fieldset>

      {/* Furnishing: required for homes, optional for shops and offices */}
      {!skips("furnishing") && (
      <fieldset className="fieldset">
        <legend>
          Furnishing{" "}
          {furnishingRequired
            ? <span className="required">*</span>
            : <span className="optional">(optional)</span>}
        </legend>
        <RadioGroup name="furnishing" options={FURNISHED_OPTIONS} />
        {errors.furnishing && (
          <span className="field-error" role="alert">{errors.furnishing.message}</span>
        )}
      </fieldset>
      )}

      {/* Age of Property */}
      {!skips("ageOfProperty") && (
      <fieldset className="fieldset">
        <legend>Age of Property</legend>
        <RadioGroup name="ageOfProperty" options={AGE_OF_PROPERTY_OPTIONS} />
      </fieldset>
      )}
    </section>
  );
};

export default React.memo(PropertyDetailsSection);