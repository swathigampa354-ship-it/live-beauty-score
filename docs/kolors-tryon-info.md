# Kolors Virtual Try-On — Full Info Pack
*Compiled 11 Aug 2026 · for the "micro product" build*

---

## 1. What it is

**Kwai-Kolors Virtual Try-On** (Kuaishou / Kling AI — Chinese tech giant, maker of Kling video gen).
A **virtual clothing try-on model**: upload a photo of a person + a photo of a garment → it generates a realistic image of **that person wearing that garment**.

**Tech behind it:**
- **Kolors backbone** — Kuaishou's proprietary text-to-image model, trained on a large Chinese + multilingual dataset for photorealism
- **IDM-VTON wrapper** — handles garment alignment, pose conditioning, and inpainting (uses the DressCode dataset; `force_dc` flag for dresses)
- Diffusion-based inpainting that **preserves the person's pose, skin tone, and body shape** while rendering fabric texture, color, and fit
- Image-in / image-out (no prompt needed — the two images are the input)

**The demo:** HuggingFace Space `Kwai-Kolors/Kolors-Virtual-Try-On` (Gradio UI, tens of thousands of likes). 3 steps: upload person → upload garment → Run. Free, queue-based.

## 2. Inputs & parameters

| Parameter | Required | Notes |
|---|---|---|
| `human_img` | yes | person photo — front-facing, 3:4 aspect recommended, face visible |
| `garm_img` | yes | clean garment photo — single item, matches the category |
| `category` | yes | `upper_body` (default) · `lower_body` · `dresses` |
| `seed` | no | reproducibility |
| `steps` | no | inference steps |
| `crop` | no | crop input if not 3:4 |
| `force_dc` | no | use DressCode version (default for dresses) |
| `mask_only` | no | return only the mask |
| `garment_des` | no | e.g. "Short Sleeve Round Neck T-shirt" |

## 3. The 4 ways to actually use it (build routes)

| Route | Cost | Commercial? | Reliability | Fit for our micro product |
|---|---|---|---|---|
| **① HF Space (free demo)** | $0 | ❌ research demo, no official API | queue-based, flaky, ToS-gray via gradio_client | Only for concept testing, not the product |
| **② fal.ai — Kling Kolors VTON v1.5** `fal-ai/kling/v1-5/kolors-virtual-try-on` | **$0.07/generation** | ✅ cleared for commercial | ~20s p50, clean REST API, pay-as-you-go | ⭐ **Best for a real product** |
| **③ Replicate** `kwai-kolors/kolors-virtual-try-on` | ~$0.10/run (pay-per-use) | ✅ (official model) · ⚠️ `cuuupid/idm-vton` is **non-commercial** | solid, simple API | Good alternative (same UX) |
| **④ Kling AI official API** (klingai.kuaishou.com) | ~$0.05/run (from ~$2k/mo packages); free limited test credits | ✅ | enterprise | Overkill for micro product |
| **⑤ Self-host** (open weights) | GPU cost (~L40S/A100, 20GB+ VRAM) | ⚠️ Kolors = academic-only until you register with Kwai; IDM-VTON = non-commercial | full control | Not feasible in our sandbox |

**Output:** 768×1024 PNG (fal) — flexible aspect ratios on Kling 1.5.

## 4. Licensing truth (read this)

- **Kolors model weights**: open for *academic research*. Commercial use requires filling a questionnaire and registering with Kwai (`kwai-kolors@kuaishou.com`).
- **IDM-VTON**: research / non-commercial license — this is why free HF spaces can't be used in a store.
- **fal.ai's hosted Kling v1.5 endpoint is cleared for commercial use** — that's the cleanest legal path at $0.07/image.
- The HF space itself warns: *anyone charging money for the free space features is a scam.*

## 5. Limitations & gotchas

- Person photo must be **front-facing**, reasonably full-body/upper-body; 3:4 helps
- Garment should be a **single clean item photo**; wrong category → bad results
- **No built-in Shopify/store integration** — this is exactly the gap a micro product fills
- Generation takes ~15–30s; paid APIs charge per successful generation
- Images leave your device → privacy matters for a consumer product (be upfront, allow deletion)

## 6. Micro-product opportunity (the gap)

The model is great but raw. Nobody gets it "as a product":
- No clean upload UX (HF space is a demo)
- No catalog / multi-garment flow ("try 5 shirts in a row")
- No before/after or share cards
- No e-commerce hook (buy/links)

**Micro product concept — "TryOn Studio":**
1. Upload selfie (or pick from saved) — client-side preview, face/pose hints
2. Pick garment: upload one, or browse a small catalog (flat-lay product photos)
3. Choose category (upper/lower/dress) → **Run → fal.ai/Replicate call → result in ~20s**
4. **Compare slider** (before/after), **share card** (image + link), history in localStorage
5. Optional: "I want this" → link to a product page (retail value story for judges)

Unit economics: $0.07/try-on · a $5 fal credit = ~70 try-ons · perfect for a hackathon demo + small real launch.
