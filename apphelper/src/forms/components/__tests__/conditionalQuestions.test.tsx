import { describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

const { questions, get, post } = vi.hoisted(() => {
  const questions: any[] = [
    { id: "Q1", formId: "F1", title: "Attending", fieldType: "Yes/No" },
    { id: "Q2", formId: "F1", title: "Guest count", fieldType: "Whole Number", required: true, showIf: { questionId: "Q1", value: "True" } },
    { id: "Q3", formId: "F1", title: "Diet", fieldType: "Checkbox", choices: [{ value: "veg", text: "Vegetarian" }, { value: "gf", text: "Gluten free" }] },
    { id: "Q4", formId: "F1", title: "Gluten notes", fieldType: "Textbox", showIf: { questionId: "Q3", value: "gf" } },
    { id: "Q5", formId: "F1", title: "Diet details", fieldType: "Textbox", showIf: { questionId: "Q3" } },
    { id: "Q6", formId: "F1", title: "Orphaned", fieldType: "Textbox", showIf: { questionId: "gone", value: "x" } }
  ];
  return { questions, get: vi.fn(async () => questions), post: vi.fn(async (_url: string, data: any) => data) };
});

vi.mock("@churchapps/helpers", async (importOriginal) => {
  const actual: any = await importOriginal();
  // Signed in, so the signed-out captcha step stays out of these tests.
  const ApiHelper = { ...actual.ApiHelper, get, post };
  Object.defineProperty(ApiHelper, "isAuthenticated", { get: () => true });
  return { ...actual, ApiHelper };
});

import { FormSubmissionEdit } from "../FormSubmissionEdit";
import { QuestionVisibility } from "../../helpers";

// A reveals B, and B's answer reveals C.
const chain: any[] = [
  { id: "A", formId: "F2", title: "Discipleship School", fieldType: "Yes/No" },
  { id: "B", formId: "F2", title: "Foundation Class", fieldType: "Multiple Choice", choices: [{ value: "c1", text: "Class 1" }, { value: "c2", text: "Class 2" }], showIf: { questionId: "A", value: "True" } },
  { id: "C", formId: "F2", title: "Class 1 notes", fieldType: "Textbox", showIf: { questionId: "B", value: "c1" } }
];

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe("QuestionVisibility", () => {
  const answers = (values: Record<string, string>) => (id: string) => (id in values ? { questionId: id, value: values[id] } : null);
  const visible = (values: Record<string, string>) => QuestionVisibility.visibleQuestions(questions, answers(values)).map((q) => q.id);

  it("shows a question only when its trigger matches", () => {
    expect(visible({})).toEqual(["Q1", "Q3", "Q6"]);
    expect(visible({ Q1: "False" })).toEqual(["Q1", "Q3", "Q6"]);
    expect(visible({ Q1: "True", Q3: "veg" })).toEqual(["Q1", "Q2", "Q3", "Q5", "Q6"]);
    expect(visible({ Q3: "veg,gf" })).toEqual(["Q1", "Q3", "Q4", "Q5", "Q6"]);
  });

  const visibleIn = (list: any[], values: Record<string, string>) => QuestionVisibility.visibleQuestions(list, answers(values)).map((q) => q.id);

  it("shows the next level of a chain only while every question above it shows", () => {
    expect(visibleIn(chain, { A: "True", B: "c1" })).toEqual(["A", "B", "C"]);
    expect(visibleIn(chain, { A: "True", B: "c2" })).toEqual(["A", "B"]);
    // B still holds the answer it was given before A changed.
    expect(visibleIn(chain, { A: "False", B: "c1" })).toEqual(["A"]);
  });

  it("ignores a missing question at the top of a chain", () => {
    expect(visibleIn(chain.slice(1), { B: "c1" })).toEqual(["B", "C"]);
  });

  it("does not loop when two questions depend on each other", () => {
    const cycle = [{ id: "X", fieldType: "Yes/No", showIf: { questionId: "Y", value: "True" } }, { id: "Y", fieldType: "Yes/No", showIf: { questionId: "X", value: "True" } }];
    expect(visibleIn(cycle, { X: "True", Y: "True" })).toEqual(["X", "Y"]);
    expect(visibleIn(cycle, { X: "True" })).toEqual([]);
  });
});

describe("FormSubmissionEdit with conditional questions", () => {
  it("hides the question, lets a hidden required question pass, and leaves its answer out", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<FormSubmissionEdit formSubmissionId="" addFormId="F1" contentType="form" contentId="F1" showHeader={false} updatedFunction={() => { }} />);
    });
    expect(container.textContent).toContain("Attending");
    expect(container.textContent).not.toContain("Guest count");
    expect(container.textContent).not.toContain("Gluten notes");

    const buttons = Array.from(container.querySelectorAll("button"));
    await act(async () => { buttons[buttons.length - 1].click(); });

    expect(post).toHaveBeenCalledTimes(1);
    const submission = post.mock.calls[0][1][0];
    expect(submission.answers.map((a: any) => a.questionId)).toEqual(["Q1", "Q3", "Q6"]);

    act(() => root.unmount());
    container.remove();
  });

  it("hides and leaves out the whole chain when the first answer changes", async () => {
    get.mockResolvedValueOnce(chain);
    post.mockClear();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const choose = async (index: number, value: string) => {
      const input = container.querySelectorAll<HTMLInputElement>("input.MuiSelect-nativeInput")[index];
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };

    await act(async () => {
      root.render(<FormSubmissionEdit formSubmissionId="" addFormId="F2" contentType="form" contentId="F2" showHeader={false} updatedFunction={() => { }} />);
    });
    await choose(0, "True");
    await choose(1, "c1");
    expect(container.textContent).toContain("Class 1 notes");

    await choose(0, "False");
    expect(container.textContent).not.toContain("Foundation Class");
    expect(container.textContent).not.toContain("Class 1 notes");

    const buttons = Array.from(container.querySelectorAll("button"));
    await act(async () => { buttons[buttons.length - 1].click(); });
    expect(post.mock.calls[0][1][0].answers.map((a: any) => [a.questionId, a.value])).toEqual([["A", "False"]]);

    act(() => root.unmount());
    container.remove();
  });
});
