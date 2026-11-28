"use strict"

const DARK_NAMED_COLORS = new Set(["black", "navy", "midnightblue", "darkblue", "darkslategray", "darkslategrey"])

function parseAttributes(tagText) {
  const attributes = {}
  const attributePattern = /([\w:-]+)\s*=\s*(["'])(.*?)\2/g
  let match

  while ((match = attributePattern.exec(tagText))) attributes[match[1].toLowerCase()] = match[3]
  return attributes
}

function numberAttribute(value) {
  if (value === undefined) return null
  const match = value.trim().match(/^(-?(?:\d+\.?\d*|\.\d+))(?:px)?$/i)
  return match ? Number(match[1]) : null
}

function isFullLength(value, expected) {
  if (value === "100%") return true
  const parsed = numberAttribute(value)
  return parsed !== null && Math.abs(parsed - expected) < 0.001
}

function parseRgbColor(color) {
  const value = color.trim().toLowerCase()
  if (DARK_NAMED_COLORS.has(value)) return [0, 0, 0]

  const hex = value.match(/^#([\da-f]{3}|[\da-f]{6})$/i)
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map(char => char + char).join("") : hex[1]
    return [0, 2, 4].map(index => Number.parseInt(digits.slice(index, index + 2), 16))
  }

  const rgb = value.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i)
  return rgb ? rgb.slice(1).map(Number) : null
}

function isDarkColor(color) {
  const rgb = parseRgbColor(color)
  if (!rgb) return false

  const luminance = rgb.map(channel => {
    const normalized = channel / 255
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  }).reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0)

  return luminance < 0.25
}

function rectFill(attributes) {
  if (attributes.fill) return attributes.fill
  const style = attributes.style ?? ""
  return style.match(/(?:^|;)\s*fill\s*:\s*([^;]+)/i)?.[1]?.trim() ?? null
}

function isDarkCanvasBackground(svgText) {
  const rootTag = svgText.match(/<svg\b[^>]*>/i)?.[0]
  if (!rootTag) return false

  const rootAttributes = parseAttributes(rootTag)
  const viewBox = rootAttributes.viewbox?.trim().split(/[\s,]+/).map(Number)
  const canvasWidth = viewBox?.length === 4 ? viewBox[2] : numberAttribute(rootAttributes.width)
  const canvasHeight = viewBox?.length === 4 ? viewBox[3] : numberAttribute(rootAttributes.height)
  const canvasX = viewBox?.length === 4 ? viewBox[0] : 0
  const canvasY = viewBox?.length === 4 ? viewBox[1] : 0
  if (!Number.isFinite(canvasWidth) || !Number.isFinite(canvasHeight)) return false

  const visibleSvg = svgText.replace(/<defs\b[^>]*>[\s\S]*?<\/defs\s*>/gi, "")
  const rectPattern = /<rect\b[^>]*>/gi
  let rectMatch

  while ((rectMatch = rectPattern.exec(visibleSvg))) {
    const attributes = parseAttributes(rectMatch[0])
    const x = numberAttribute(attributes.x) ?? 0
    const y = numberAttribute(attributes.y) ?? 0
    const opacity = Number(attributes.opacity ?? attributes["fill-opacity"] ?? 1)
    const fill = rectFill(attributes)

    if (
      Math.abs(x - canvasX) < 0.001
      && Math.abs(y - canvasY) < 0.001
      && isFullLength(attributes.width, canvasWidth)
      && isFullLength(attributes.height, canvasHeight)
      && opacity >= 0.99
      && fill
      && isDarkColor(fill)
    ) return true
  }

  return false
}

module.exports = {
  "require-dark-bg-svg": {
    meta: {
      type: "problem",
      docs: {
        description: "require every SVG to include a full-canvas dark background rectangle",
      },
      schema: [],
      messages: {
        missingDarkBackground: "Every SVG needs an opaque, full-canvas dark background rectangle.",
      },
    },
    create(context) {
      return {
        Program(node) {
          const svgText = context.sourceCode.text.replace(/^\/\/ ?/gm, "")
          if (isDarkCanvasBackground(svgText)) return

          context.report({ node, messageId: "missingDarkBackground" })
        },
      }
    },
  },
}
