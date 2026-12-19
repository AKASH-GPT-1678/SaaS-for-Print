# Printar testing standard

These are the rules for every test written in this repository, by people or by
agents. They describe what the existing suites already do well; follow them and
copy the style of the nearest existing test.

## 1. Principles

1. **Test behaviour, not implementation.** Assert what a shop owner, a customer,
   or an API caller can observe: rendered text, roles, HTTP status and body,
   saved data. Do not assert private functions, internal state, or CSS classes.
2. **The spec is the source of truth.** When `docs/features/<feature>/spec.md`
   exists, test what it says should happen. If the code disagrees with the spec,
   that is a bug to report, not a behaviour to lock in with a test.
3. **Every bug fix gets a regression test** that fails before the fix and passes
   after it.
4. **Tests are deterministic.** No real network, no real time-dependent waits,
   no order dependence between tests. Each test sets up the data it needs.
5. **No real data.** Use obvious fake values: `shop@example.com`,
   `browser-test-token`, generated UUIDs, tiny generated images. Never use real
   customer names, phone numbers, ID numbers, documents, or real keys.

## 2. Choose the right layer

Use the cheapest layer that can prove the behaviour.

| What changed | Layer | Location |
| --- | --- | --- |
| Pure TypeScript logic (helpers, document transforms, calculations) | Vitest unit | `frontend/tests/vitest/unit/*.test.ts` |
| A client React component's interaction | Vitest + React Testing Library | `frontend/tests/vitest/components/*.test.tsx` |
| A full page, routing, async Server Components, printing, layout | Playwright | `frontend/tests/playwright/*.spec.ts` |
| Backend service logic with collaborators | JUnit 5 + Mockito | `saasprint/src/test/java/.../service/*Test.java` |
| An HTTP endpoint, security, validation, persistence, shop scoping | `@SpringBootTest` + MockMvc + H2 | `saasprint/src/test/java/...` |

## 3. What every change must cover

For each feature or fix, cover the items that apply:

- **Happy path:** the main thing works end to end at the chosen layer.
- **Validation and errors:** bad input is rejected with the right message or
  status, and the UI shows the error.
- **Shop isolation:** one shop can never read, change, or delete another shop's
  data. Backend endpoints must return 404 (not the data) for another shop.
- **Authentication:** protected endpoints reject missing or invalid tokens.
- **Nothing half-saved:** a failed request leaves no partial records behind.
- **Edge cases from the spec:** limits, empty states, duplicates, stale versions.

## 4. Frontend rules

- Import `describe`, `it`, `expect`, `vi` from `vitest`; Playwright tests import
  `test` and `expect` from `@playwright/test`.
- Query like a user: `getByRole`, then `getByLabelText`, then `getByText`.
  Use `getByTestId` only when nothing accessible exists.
- Drive interactions with `const user = userEvent.setup()`, not `fireEvent`.
- Mock at the boundary: mock `@/lib/api` (or the feature's API module), not the
  component's own internals.
- Wait with `findBy...`, `waitFor`, or Playwright's auto-waiting `expect`. Never
  use fixed sleeps or `page.waitForTimeout`.
- Playwright: mock the backend with `page.route`, set auth with
  `page.addInitScript` (see `tests/playwright/agreements.spec.ts`).
- No snapshot tests.
- Format new files with Biome so the pre-commit check passes.

## 5. Backend rules

- Test method names are sentences in camelCase that state the behaviour:
  `otherShopCannotReadTemplate`, not `test1`.
- Unit tests: `@ExtendWith(MockitoExtension.class)` with `@Mock` and
  `@InjectMocks`, as in `UserServiceTest`.
- Endpoint tests: `@SpringBootTest` with the in-memory H2 properties and
  `@AutoConfigureMockMvc`, as in `AgreementTemplateTest`. Clear the repositories
  in `@BeforeEach`.
- Assert the HTTP status **and** the response body **and**, when data changes,
  the repository state.
- Use a test-only `jwt.secret`; never read real secrets or `.env` files.

## 6. Never

- Change implementation code to make a test pass.
- Weaken, skip, or delete an assertion to make a test pass.
- Commit `.only`, `.skip`, `@Disabled`, or `forbidOnly` workarounds.
- Depend on another test's data or on run order.
- Call real external services (Razorpay, Resend, AWS).

## 7. Running tests

From `frontend/`:

```bash
pnpm exec vitest run tests/vitest/unit/<file>.test.ts   # one Vitest file
pnpm test                                               # all Vitest tests
pnpm exec playwright test tests/playwright/<file>.spec.ts
pnpm exec biome check --write <files>                   # format new tests
```

From `saasprint/`:

```bash
./mvnw test -Dtest=<ClassName>      # one class (mvnw.cmd on Windows)
./mvnw test                         # everything
```

## 8. Definition of done

A change is tested when the relevant items in section 3 are covered, the new
tests pass, the existing tests still pass, and any spec-versus-code
disagreements are written down for a person to decide.
