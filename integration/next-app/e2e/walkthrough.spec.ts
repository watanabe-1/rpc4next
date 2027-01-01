import { expect, test } from "@playwright/test";

test.describe("RPC walkthrough", () => {
  test("the query flag changes the user response", async ({ page }) => {
    await page.goto("/");
    const load = page.getByRole("button", { name: "Load user" });
    const result = page.getByRole("status", { name: "User response" });

    await load.click();
    await expect(result).toHaveText("200 OK · demo-user · includePosts=true");
    await page.getByRole("checkbox", { name: "Include posts" }).uncheck();
    await expect(
      page.getByText("/api/users/demo-user?includePosts=false", { exact: true }),
    ).toBeVisible();
    await load.click();
    await expect(result).toHaveText("200 OK · demo-user · includePosts=false");
  });

  test("an empty title returns a validation error and can be corrected", async ({ page }) => {
    await page.goto("/");
    const submit = page.getByRole("button", { name: "Create post" });
    const result = page.getByRole("status", { name: "Post response" });

    const rejected = page.waitForResponse("**/api/posts");
    await submit.click();
    const response = await rejected;
    expect(response.request().method()).toBe("POST");
    expect(response.status()).toBe(400);
    await expect(result).toHaveText("400 BAD_REQUEST: Enter a post title.");
    await page.getByRole("textbox", { name: "Post title" }).fill("My first post");
    await submit.click();
    await expect(result).toHaveText("201 Created · My first post");
  });

  test("a network failure leaves the user request available for retry", async ({ page }) => {
    await page.goto("/");
    await page.route("**/api/users/demo-user?*", (route) => route.abort(), { times: 1 });
    const load = page.getByRole("button", { name: "Load user" });
    const result = page.getByRole("status", { name: "User response" });

    await load.click();
    await expect(result).toHaveText("Could not load the user. Try again.");
    await load.click();
    await expect(result).toHaveText("200 OK · demo-user · includePosts=true");
  });
});
