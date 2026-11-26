"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ReferenceData } from "../db/reference-data.ts";
import {
  interpretationResponseSchema, referenceDataSchema, savedRequestResponseSchema, submissionSchema,
  type Answer, type FieldErrors, type InterpretationRequest, type InterpretationResponse,
  type StoredRequest, type Submission,
} from "../lib/contracts.ts";
import { ApiFailure, jsonBody, requestJson } from "../lib/client-api.ts";
import { areaDisplayName } from "../lib/area-label.ts";
import { helpRequestMessage } from "../lib/interpretation.ts";
import { reviewFromInput } from "../lib/review.ts";
import { toFieldErrors } from "../lib/validation.ts";

function FieldError({ field, errors }: { field: string; errors: FieldErrors }) {
  return errors[field]?.length
    ? <p className="field-error" id={`${field}-error`}>{errors[field].join(" ")}</p> : null;
}

function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
    event.preventDefault();
    if (!event.repeat) event.currentTarget.form?.requestSubmit();
  }
}

export default function Reporting() {
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [referenceError, setReferenceError] = useState("");
  const [description, setDescription] = useState("");
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [answerText, setAnswerText] = useState("");
  const [messages, setMessages] = useState<{ role: "employee" | "assistant"; text: string }[]>([]);
  const [result, setResult] = useState<InterpretationResponse | null>(null);
  const [pending, setPending] = useState<InterpretationRequest | null>(null);
  const [review, setReview] = useState<Submission | null>(null);
  const [receipt, setReceipt] = useState<StoredRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [helpRequested, setHelpRequested] = useState(false);
  const [notice, setNotice] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const reply = useRef<HTMLTextAreaElement>(null);
  const phase = receipt ? "receipt" : review ? "review" : result?.status ?? "entry";

  const loadReference = useCallback(async () => {
    try {
      const data = await requestJson("/api/reference", referenceDataSchema);
      setReference(data);
      setReferenceError("");
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw error;
      setReferenceError(error.message);
    }
  }, []);

  useEffect(() => { void loadReference(); }, [loadReference]);
  useEffect(() => {
    if (phase === "clarification") reply.current?.focus();
    else heading.current?.focus();
  }, [phase, result]);

  async function interpret(input: InterpretationRequest) {
    setPending(input);
    setAnswers(input.answers);
    setBusy(true);
    setNotice("Preparing your request...");
    setErrors({});
    try {
      const response = await requestJson("/api/interpret", interpretationResponseSchema, jsonBody(input));
      setResult(response);
      if (response.status === "error") {
        setNotice(response.message);
      } else {
        setAnswerText("");
        setHelpRequested(response.helpRequestNote);
        setNotice(response.status === "clarification" ? response.question.text : "");
        if (response.status === "clarification") {
          setMessages((current) => [...current, { role: "assistant", text: response.question.text }]);
        }
        if (response.status === "ready") {
          const nextReview = reviewFromInput(input, response.draft);
          setReview(nextReview);
          if (nextReview.description.length > 1_000) {
            setErrors({ description: ["Shorten the combined description to 1,000 characters before confirming."] });
          }
        }
      }
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw error;
      if (error.code === "INVALID_INPUT") {
        setErrors(error.fieldErrors);
      } else {
        setResult({ status: "error", code: "AI_UNAVAILABLE", message: error.message });
      }
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function start() {
    if (!description.trim()) {
      setErrors({ description: ["Describe the issue before continuing."] });
      setNotice("Describe the issue before continuing.");
      return;
    }
    setMessages([{ role: "employee", text: description }]);
    void interpret({ description, answers: [] });
  }

  function answer(answer: Answer) {
    if (busy || !result || result.status !== "clarification") return;
    const input = { description, answers: [...answers, answer], draft: result.draft };
    const text = answer.kind === "text" ? answer.value
      : "options" in result.question
        ? result.question.options.find((option) => option.id === answer.value)?.label : undefined;
    if (!text) throw new Error("The reply must match the current question.");
    setMessages((current) => [...current, { role: "employee", text }]);
    void interpret(input);
  }

  function continueManually() {
    const input = pending ?? { description, answers };
    const nextReview = reviewFromInput(input);
    setReview(nextReview);
    setNotice("");
    setErrors(nextReview.description.length > 1_000
      ? { description: ["Shorten the combined description to 1,000 characters before confirming."] } : {});
  }

  async function save() {
    if (!review) return;
    const parsed = submissionSchema.safeParse(review);
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      setNotice("Check the highlighted fields before confirming.");
      return;
    }
    setBusy(true);
    setErrors({});
    setNotice("Saving your request...");
    try {
      const response = await requestJson("/api/requests", savedRequestResponseSchema, jsonBody(parsed.data));
      setReceipt(response.request);
      setNotice("Your request was saved.");
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw error;
      setErrors(error.fieldErrors);
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setDescription("");
    setAnswers([]);
    setAnswerText("");
    setMessages([]);
    setResult(null);
    setPending(null);
    setReview(null);
    setReceipt(null);
    setHelpRequested(false);
    setNotice("");
    setErrors({});
  }

  function updateReview<K extends keyof Submission>(key: K, value: Submission[K]) {
    setReview((current) => current ? { ...current, [key]: value } : current);
  }

  const question = result?.status === "clarification" ? result.question : null;
  const excluded = result?.status === "not_a_report" || result?.status === "out_of_scope";
  const title = receipt ? "Request saved" : review ? "Review your request"
    : question ? "Let's finish your report" : result?.status === "error" ? "Assistance unavailable" : "Report a facilities issue";

  return (
    <main>
      <p className="eyebrow">WorkOrder Express / Employee reporting</p>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <div role="status" aria-live="polite" aria-atomic="true"
        className={question && notice === question.text ? "sr-only" : "status-message"}>{notice}</div>
      {helpRequested && <p className="info-note">{helpRequestMessage}</p>}
      {!reference && (
        <section className="card">
          <p role={referenceError ? "alert" : "status"}>{referenceError || "Loading facility areas..."}</p>
          {referenceError && <button type="button" onClick={() => void loadReference()}>Retry loading areas</button>}
        </section>
      )}
      {reference && receipt && (
        <section className="card">
          <p>Facilities received your request.</p>
          <p className="receipt-id">{receipt.displayId}</p>
          <p>Keep this identifier for reference. This demo does not verify reporter identity.</p>
          <button type="button" onClick={reset}>Report another issue</button>
        </section>
      )}
      {reference && review && !receipt && (
        <form className="card form-stack" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <p>Edit any field, then explicitly confirm. Reporter details are employee-provided, not verified identity.</p>
          <fieldset disabled={busy} className="form-stack">
            <legend className="sr-only">Reviewed request details</legend>
            <div>
              <label htmlFor="review-description">Issue description</label>
              <textarea id="review-description" rows={5} maxLength={1_000} value={review.description}
                aria-invalid={!!errors.description} aria-describedby="review-count description-error"
                onChange={(event) => updateReview("description", event.target.value)} />
              <p id="review-count" className="character-count">{1_000 - review.description.length} characters remaining</p>
              <FieldError field="description" errors={errors} />
            </div>
            <div>
              <label htmlFor="areaId">Area</label>
              <select id="areaId" value={review.areaId} aria-invalid={!!errors.areaId} aria-describedby="areaId-error"
                onChange={(event) => setReview({ ...review, areaId: event.target.value, assetId: null })}>
                <option value="">Choose an area</option>
                {reference.buildings.map((building) => (
                  <optgroup key={building.id} label={building.name}>
                    {reference.areas.filter((area) => area.buildingId === building.id).map((area) => (
                      <option key={area.id} value={area.id}>{areaDisplayName(area.name, building.name)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <FieldError field="areaId" errors={errors} />
            </div>
            <div>
              <label htmlFor="landmark">Landmark (optional)</label>
              <input id="landmark" maxLength={100} value={review.landmark ?? ""}
                aria-invalid={!!errors.landmark} aria-describedby="landmark-error"
                onChange={(event) => updateReview("landmark", event.target.value || null)} />
              <FieldError field="landmark" errors={errors} />
            </div>
            <div>
              <label htmlFor="categoryId">Maintenance category</label>
              <select id="categoryId" value={review.categoryId} aria-invalid={!!errors.categoryId}
                aria-describedby="categoryId-error" onChange={(event) => updateReview("categoryId", event.target.value)}>
                {reference.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
              <FieldError field="categoryId" errors={errors} />
            </div>
            <div>
              <label htmlFor="assetId">Affected asset (optional)</label>
              <p id="asset-hint">If you know the asset, select it. Otherwise choose I don&apos;t know.</p>
              <select id="assetId" value={review.assetId ?? ""} aria-invalid={!!errors.assetId}
                aria-describedby="asset-hint assetId-error" onChange={(event) => updateReview("assetId", event.target.value || null)}>
                <option value="">I don&apos;t know</option>
                {reference.assets.filter((asset) => asset.areaId === review.areaId).map((asset) => (
                  <option key={asset.id} value={asset.id}>{asset.name}</option>
                ))}
              </select>
              <FieldError field="assetId" errors={errors} />
            </div>
            <div>
              <label htmlFor="reporterName">Your name</label>
              <input id="reporterName" autoComplete="name" value={review.reporterName} aria-invalid={!!errors.reporterName}
                aria-describedby="reporterName-error" onChange={(event) => updateReview("reporterName", event.target.value)} />
              <FieldError field="reporterName" errors={errors} />
            </div>
            <div>
              <label htmlFor="reporterEmail">Company email</label>
              <input id="reporterEmail" type="email" autoComplete="email" value={review.reporterEmail}
                aria-invalid={!!errors.reporterEmail} aria-describedby="reporterEmail-error"
                onChange={(event) => updateReview("reporterEmail", event.target.value)} />
              <FieldError field="reporterEmail" errors={errors} />
            </div>
            <button type="submit">{busy ? "Saving..." : notice ? "Confirm and try saving again" : "Confirm and send request"}</button>
          </fieldset>
        </form>
      )}
      {reference && !review && !receipt && messages.length > 0 && !excluded && (
        <section className="card" aria-label="Reporting conversation">
          <ol className="chat-transcript">
            {messages.map((message, index) => (
              <li key={index} className={`chat-message ${message.role}`}>
                <span className="chat-speaker">{message.role === "employee" ? "You" : "WorkOrder Express"}</span>
                <p>{message.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {reference && !review && !receipt && result?.status === "error" && (
        <section className="card form-stack">
          <p>Your description and clarification answers are still here.</p>
          <div className="button-stack">
            <button type="button" disabled={busy} onClick={() => pending && void interpret(pending)}>Retry assistance</button>
            <button type="button" className="secondary" disabled={busy} onClick={continueManually}>Continue manually</button>
          </div>
        </section>
      )}
      {reference && !review && !receipt && question && (
        <section className="card">
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!answerText.trim()) { setNotice("Enter a reply or choose a suggested answer."); return; }
            answer({ kind: "text", value: answerText });
          }}>
            <fieldset disabled={busy} className="form-stack">
              <legend className="sr-only">Reply to the current question</legend>
              <div>
                <label htmlFor="answer">Your reply</label>
                <textarea ref={reply} id="answer" maxLength={300} rows={2} value={answerText}
                  aria-invalid={!!errors.answers} aria-describedby="answer-count answer-keyboard-hint answers-error"
                  onKeyDown={submitOnEnter}
                  onChange={(event) => setAnswerText(event.target.value)} />
                <p id="answer-count" className="character-count">{300 - answerText.length} characters remaining</p>
                <p id="answer-keyboard-hint" className="character-count">Enter to send. Shift+Enter for a new line.</p>
                <FieldError field="answers" errors={errors} />
              </div>
              {"options" in question && (
                <div className="quick-replies" role="group" aria-label="Suggested replies">
                  {question.options.map((option) => (
                    <button key={option.id} type="button" className="secondary" onClick={() => {
                      if (question.kind === "scope") {
                        if (option.id !== "facilities" && option.id !== "production_equipment") {
                          throw new Error("Unknown scope option.");
                        }
                        answer({ kind: "scope", value: option.id });
                      } else {
                        answer({ kind: question.kind, value: option.id });
                      }
                    }}>{option.label}</button>
                  ))}
                </div>
              )}
              <button type="submit">{busy ? "Sending..." : "Send reply"}</button>
            </fieldset>
          </form>
        </section>
      )}
      {reference && !review && !receipt && (!result || excluded) && (
        <form className="card form-stack" onSubmit={(event) => { event.preventDefault(); start(); }}>
          {excluded && result && "message" in result && <p className="info-note">{result.message}</p>}
          <p>Describe the facilities issue in your own words. For example: The restroom faucet in Building B is leaking.</p>
          <label htmlFor="description">What is the issue?</label>
          <textarea id="description" rows={5} maxLength={1_000} value={description} disabled={busy}
            aria-invalid={!!errors.description} aria-describedby="description-count description-keyboard-hint description-error"
            onKeyDown={submitOnEnter}
            onChange={(event) => { setDescription(event.target.value); setAnswers([]); setResult(null); setMessages([]); setHelpRequested(false); }} />
          <p id="description-count" className="character-count">
            {1_000 - description.length} characters remaining{description.length === 1_000 ? " - limit reached" : ""}
          </p>
          <p id="description-keyboard-hint" className="character-count">Enter to send. Shift+Enter for a new line.</p>
          <FieldError field="description" errors={errors} />
          <button type="submit" disabled={busy}>{busy ? "Preparing..." : "Continue"}</button>
        </form>
      )}
    </main>
  );
}
