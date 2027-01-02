// Exercise the same menu, browser picker and confirmation as a visitor.
export async function chooseProject(page, file) {
  const menu = page.locator(".project .menu");
  if (!(await menu.evaluate((el) => el.open)))
    await menu.locator("summary").click();
  await menu.getByRole("button", { name: "Import project" }).click();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Choose file" }).click(),
  ]);
  await picker.setFiles(file);
}
export async function openProject(page, file) {
  await chooseProject(page, file);
  await page.getByRole("button", { name: "Open project", exact: true }).click();
}
