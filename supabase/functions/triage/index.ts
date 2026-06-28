// Supabase Edge Function: triage
// Groups a question's open-ended answers into themes and flags unique
// perspectives using Gemini structured outputs, then persists clusters and
// answer assignments. Invoked from the host console.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface AiCluster {
  label: string
  summary: string
  answer_ids: string[]
}
interface AiQuestionResult {
  question_id: string
  clusters: AiCluster[]
  unique_answer_ids: string[]
}
interface AiBatchResult {
  questions: AiQuestionResult[]
}

interface QuestionInput {
  id: string
  text: string
  answers: { id: string; text: string }[]
}

// Gemini structured-output schema (OpenAPI subset — no additionalProperties).
// All questions are triaged in a single call to minimize API requests (free-tier
// rate limits), so the schema is keyed by question.
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question_id: { type: 'string', description: 'The id of the question being triaged' },
          clusters: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string', description: 'Short theme name (2-5 words)' },
                summary: { type: 'string', description: '1-2 sentence synthesis of the grouped answers' },
                answer_ids: { type: 'array', items: { type: 'string' } },
              },
              required: ['label', 'summary', 'answer_ids'],
            },
          },
          unique_answer_ids: {
            type: 'array',
            items: { type: 'string' },
            description: 'IDs of answers expressing a standout perspective not shared by others',
          },
        },
        required: ['question_id', 'clusters', 'unique_answer_ids'],
      },
    },
  },
  required: ['questions'],
}

const GEMINI_MODEL = 'gemini-2.5-flash'

// Retry only on transient errors (rate limit / overloaded) with backoff, so a
// momentary free-tier 429 doesn't fail the whole triage.
async function fetchGeminiWithRetry(url: string, init: RequestInit, log: (...a: unknown[]) => void): Promise<Response> {
  const delays = [2000, 5000] // ms; up to 2 retries
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init)
    if (res.status !== 429 && res.status !== 503) return res
    if (attempt >= delays.length) return res
    log(`Gemini ${res.status} (rate limited/overloaded) — retrying in ${delays[attempt]}ms`)
    await new Promise((r) => setTimeout(r, delays[attempt]))
  }
}

async function callGemini(questions: QuestionInput[], log: (...a: unknown[]) => void): Promise<AiBatchResult> {
  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured')

  const system = [
    'You triage open-ended team feedback about a software service.',
    'You are given multiple questions. Each question has an id, text, and a list of answers (each with an id and text).',
    'For EACH question independently: group answers that express the SAME underlying idea into a small number of themes (clusters).',
    'For each cluster: give a short label and a 1-2 sentence summary synthesizing the grouped answers.',
    'Separately, identify answers that express a genuinely unique or standout perspective not shared by others, and list their ids in unique_answer_ids. Unique answers must NOT also appear in a cluster.',
    'Within a question, every answer id must appear exactly once: either inside one cluster or in unique_answer_ids.',
    'Only use the exact answer ids provided, and only group answers within their own question. Do not invent ids or mix answers across questions.',
    'Return one result object per question, echoing back its question_id. Prefer fewer, meaningful clusters over many tiny ones.',
  ].join(' ')

  const user = JSON.stringify({ questions })

  const totalAnswers = questions.reduce((n, q) => n + q.answers.length, 0)
  log(`calling Gemini model=${GEMINI_MODEL} questions=${questions.length} answers=${totalAnswers}`)
  const startedAt = Date.now()
  const res = await fetchGeminiWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          maxOutputTokens: 8192,
        },
      }),
    },
    log
  )
  log(`Gemini responded status=${res.status} in ${Date.now() - startedAt}ms`)

  if (!res.ok) {
    const detail = await res.text()
    log('Gemini HTTP error', res.status, detail)
    throw new Error(`Gemini error ${res.status}: ${detail}`)
  }

  const data = await res.json()
  if (data.promptFeedback?.blockReason) {
    log('Gemini blocked the request:', JSON.stringify(data.promptFeedback))
    throw new Error(`Gemini blocked the request: ${data.promptFeedback.blockReason}`)
  }

  const finishReason = data.candidates?.[0]?.finishReason
  if (finishReason && finishReason !== 'STOP') {
    log(`Gemini finishReason=${finishReason}`)
  }

  const content = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!content) {
    log('Empty Gemini response. Full payload:', JSON.stringify(data))
    throw new Error('Empty response from Gemini')
  }

  // Strip markdown code fences if the model wrapped the JSON.
  const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
  try {
    const parsed = JSON.parse(cleaned) as AiBatchResult
    log(`parsed AI result for ${parsed.questions?.length ?? 0} questions`)
    return parsed
  } catch (e) {
    log('Failed to parse Gemini JSON. Raw content:', content)
    throw new Error(`Failed to parse Gemini response: ${e instanceof Error ? e.message : 'invalid JSON'}`)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const reqId = crypto.randomUUID().slice(0, 8)
  const log = (...args: unknown[]) => console.log(`[triage:${reqId}]`, ...args)
  const logErr = (...args: unknown[]) => console.error(`[triage:${reqId}]`, ...args)

  try {
    const body = await req.json().catch(() => ({}))
    // question_id is optional: when omitted, the whole session is triaged in a
    // single Gemini call (the default, to minimize free-tier API requests).
    const { session_id, question_id } = body as { session_id?: string; question_id?: string }
    log('request received', { session_id, question_id: question_id ?? '(all)' })

    if (!session_id) {
      logErr('missing session_id')
      return json({ error: 'session_id is required' }, 400)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceKey) {
      logErr('missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in function env')
      return json({ error: 'Server misconfiguration: Supabase env vars missing' }, 500)
    }
    if (!Deno.env.get('GEMINI_API_KEY')) {
      logErr('missing GEMINI_API_KEY secret')
      return json({ error: 'Server misconfiguration: GEMINI_API_KEY not set' }, 500)
    }

    const supabase = createClient(supabaseUrl, serviceKey)

    // Load the target questions (one, or all in the session).
    let qQuery = supabase.from('session_questions').select('id, text').eq('session_id', session_id)
    if (question_id) qQuery = qQuery.eq('id', question_id)
    const { data: questionRows, error: qErr } = await qQuery.order('sort_order')
    if (qErr) {
      logErr('failed to load questions:', qErr.message)
      return json({ error: `Failed to load questions: ${qErr.message}` }, 500)
    }
    if (!questionRows || questionRows.length === 0) {
      return json({ error: 'No questions found for this session' }, 404)
    }

    // Load all answers for those questions in one query.
    const questionIds = questionRows.map((q: { id: string }) => q.id)
    const { data: answerRows, error: aErr } = await supabase
      .from('answers')
      .select('id, text, question_id')
      .in('question_id', questionIds)
    if (aErr) {
      logErr('failed to load answers:', aErr.message)
      return json({ error: `Failed to load answers: ${aErr.message}` }, 500)
    }

    const answersByQuestion = new Map<string, { id: string; text: string }[]>()
    for (const a of (answerRows ?? []) as { id: string; text: string; question_id: string }[]) {
      const list = answersByQuestion.get(a.question_id) ?? []
      list.push({ id: a.id, text: a.text })
      answersByQuestion.set(a.question_id, list)
    }

    // Only send questions that actually have answers to the model.
    const inputs: QuestionInput[] = questionRows
      .map((q: { id: string; text: string }) => ({ id: q.id, text: q.text, answers: answersByQuestion.get(q.id) ?? [] }))
      .filter((q: QuestionInput) => q.answers.length > 0)

    if (inputs.length === 0) {
      log('no answers to triage')
      return json({ clusters: 0, unique: 0, message: 'No answers to triage' })
    }
    log(`triaging ${inputs.length} question(s) in a single Gemini call`)

    // ── Single Gemini call for the whole batch ──
    const ai = await callGemini(inputs, log)
    const resultByQuestion = new Map(ai.questions?.map((q) => [q.question_id, q]) ?? [])

    let totalClusters = 0
    let totalUnique = 0

    for (const q of inputs) {
      const result = resultByQuestion.get(q.id)
      if (!result) {
        logErr(`Gemini returned no result for question ${q.id}; leaving it untouched`)
        continue
      }
      const validIds = new Set(q.answers.map((a) => a.id))

      // Reset any prior triage for this question.
      const { error: resetErr } = await supabase
        .from('answers')
        .update({ cluster_id: null, is_unique: false })
        .eq('question_id', q.id)
      if (resetErr) logErr('failed to reset prior answer assignments:', resetErr.message)

      const { error: delErr } = await supabase.from('clusters').delete().eq('question_id', q.id)
      if (delErr) logErr('failed to delete prior clusters:', delErr.message)

      // Insert new AI clusters and assign their members.
      let order = 0
      for (const c of result.clusters ?? []) {
        const members = (c.answer_ids ?? []).filter((id) => validIds.has(id))
        if (members.length === 0) continue
        const { data: cluster, error: cErr } = await supabase
          .from('clusters')
          .insert({
            session_id,
            question_id: q.id,
            label: c.label?.slice(0, 120) || 'Group',
            summary: c.summary ?? null,
            source: 'ai',
            sort_order: order++,
          })
          .select()
          .single()
        if (cErr) {
          logErr('failed to insert cluster:', cErr.message)
          continue
        }
        if (cluster) {
          const { error: assignErr } = await supabase
            .from('answers')
            .update({ cluster_id: cluster.id, is_unique: false })
            .in('id', members)
          if (assignErr) logErr('failed to assign answers to cluster:', assignErr.message)
          else totalClusters++
        }
      }

      // Flag unique perspectives (only those not assigned to a cluster).
      const uniqueIds = (result.unique_answer_ids ?? []).filter((id) => validIds.has(id))
      if (uniqueIds.length > 0) {
        const { error: uniqueErr } = await supabase
          .from('answers')
          .update({ is_unique: true, cluster_id: null })
          .in('id', uniqueIds)
        if (uniqueErr) logErr('failed to flag unique answers:', uniqueErr.message)
        else totalUnique += uniqueIds.length
      }
    }

    log(`done: questions=${inputs.length} clusters=${totalClusters} unique=${totalUnique}`)
    return json({ questions: inputs.length, clusters: totalClusters, unique: totalUnique })
  } catch (e) {
    logErr('unhandled error:', e instanceof Error ? e.stack ?? e.message : String(e))
    return json({ error: e instanceof Error ? e.message : 'Unknown error' }, 500)
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
