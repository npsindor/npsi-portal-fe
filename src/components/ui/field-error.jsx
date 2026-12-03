// A form field's own error message, shown right under the field (red, announced to screen readers). The field's
// wrapper gets the "field-invalid" class (index.css) so its input / select / textarea turns red too.
export default function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="field-error mt-1 flex items-start gap-1 text-xs font-medium text-destructive">
      <span aria-hidden="true">⚠</span>
      <span>{message}</span>
    </p>
  );
}

// Scrolls to the first field with an error and puts the cursor there (ids in the order of the form).
export const focusFirstError = (ids) => {
  const id = ids.find((candidate) => document.getElementById(candidate));
  if (!id) return;
  const element = document.getElementById(id);
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.focus({ preventScroll: true });
};
