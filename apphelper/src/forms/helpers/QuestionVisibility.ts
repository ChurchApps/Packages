import { AnswerInterface, QuestionInterface } from "@churchapps/helpers";

export class QuestionVisibility {
  // A question shows when its condition matches and the question it depends on is showing too.
  // A condition on a question that no longer exists, or one that loops back, is ignored rather than hiding the question for good.
  static isVisible(question: QuestionInterface, questions: QuestionInterface[], getAnswer: (questionId: string) => AnswerInterface | null, seen: Set<string> = new Set()): boolean {
    const condition = question.showIf;
    if (!condition?.questionId || seen.has(question.id || "")) return true;
    const trigger = questions.find((q) => q.id === condition.questionId);
    if (!trigger) return true;
    if (!QuestionVisibility.matches(trigger, condition.value, getAnswer)) return false;
    seen.add(question.id || "");
    return QuestionVisibility.isVisible(trigger, questions, getAnswer, seen);
  }

  private static matches(trigger: QuestionInterface, expected: string | undefined, getAnswer: (questionId: string) => AnswerInterface | null) {
    const value = getAnswer(trigger.id || "")?.value || "";
    if (!expected) return value !== "";
    if (trigger.fieldType === "Checkbox") return value.split(",").includes(expected);
    return value === expected;
  }

  static visibleQuestions(questions: QuestionInterface[], getAnswer: (questionId: string) => AnswerInterface | null) {
    return questions.filter((q) => QuestionVisibility.isVisible(q, questions, getAnswer));
  }
}
