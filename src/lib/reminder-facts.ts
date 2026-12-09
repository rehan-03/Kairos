const amountFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});

export function reminderFigures(amount: number, dueDate: string | Date, upiId: string) {
  return {
    amountText: `₹${amountFormat.format(amount)}`,
    dueDateText: dateFormat.format(new Date(dueDate)),
    upiId: upiId.trim(),
  };
}

export type ReminderFigures = ReturnType<typeof reminderFigures>;

export function hasReminderFigures(text: string, figures: ReminderFigures) {
  return [figures.amountText, figures.dueDateText, figures.upiId].every((value) => value && text.includes(value));
}
