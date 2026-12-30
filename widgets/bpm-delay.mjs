export function delays(value) {
  if (!/^\d{1,3}([.,]\d)?$/.test(value)) return null
  const bpm = Number(value.replace(',', '.'))
  if (bpm < 30 || bpm > 300) return null
  const quarter = 60000 / bpm
  return [quarter, quarter / 2, quarter / 4, quarter * 3 / 4, quarter / 3]
    .map(ms => String(Math.round(ms * 100) / 100))
}

// Hold at most eight timestamps (seven intervals). Ignored bounce must not
// move the reference beat. An out-of-range interval starts a new count.
export function recordTap(taps, now) {
  const gap = taps.length ? now - taps.at(-1) : null
  if (gap !== null && gap < 100) return null
  const restart = gap !== null && (gap < 200 || gap > 2000)
  if (restart) taps.length = 0
  taps.push(now)
  if (taps.length > 8) taps.shift()
  if (taps.length < 4) return { bpm: '', restart }
  const intervals = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b)
  const mid = Math.floor(intervals.length / 2)
  const median = intervals.length % 2 ? intervals[mid] : (intervals[mid - 1] + intervals[mid]) / 2
  return { bpm: String(Math.round(600000 / median) / 10), restart }
}

export function embedHtml(linked) {
  const url = 'https://audiobpmcalculator.com/embed/bpm-delay/' + (linked ? '' : '#credit=off')
  const sandbox = linked ? 'allow-scripts allow-popups allow-popups-to-escape-sandbox' : 'allow-scripts'
  return `<iframe src="${url}" title="Tap tempo and calculate delay in milliseconds" width="100%" height="360" style="display:block;border:0" loading="lazy" referrerpolicy="no-referrer" sandbox="${sandbox}" credentialless></iframe>`
}

export function mountWidget(doc) {
  const byId = id => doc.getElementById(id)
  const input = byId('bpm')
  const notice = byId('notice')
  const values = doc.querySelectorAll('dd')
  const taps = []
  function update(message, times = delays(input.value), invalid = false) {
    values.forEach((cell, i) => { cell.textContent = times?.[i] ?? '—' })
    input.setAttribute('aria-invalid', String(invalid))
    notice.toggleAttribute('data-error', invalid)
    notice.textContent = message
  }
  function reset() {
    taps.length = 0
    input.value = '120'
    update('Example: 120 BPM. Tap four beats.')
  }
  reset()
  byId('reset').onclick = reset
  input.oninput = () => {
    taps.length = 0
    const times = delays(input.value)
    update(times ? 'Delay times in milliseconds.' : 'Enter 30–300 BPM, up to 1 decimal.', times, !times)
  }
  byId('tap').onkeydown = event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
  }
  byId('tap').onclick = () => {
    const result = recordTap(taps, performance.now())
    if (!result) return
    input.value = result.bpm
    update(result.bpm ? `Tapped: ${result.bpm} BPM.` : `${result.restart ? 'Restarted. ' : ''}Beat ${taps.length} of 4`)
  }
  doc.addEventListener('visibilitychange', () => {
    if (!doc.hidden || !taps.length) return
    taps.length = 0
    if (!input.value) update('Tap four beats or enter a BPM.')
  })

  const dialog = doc.querySelector('dialog')
  const code = byId('code')
  const copy = byId('copy')
  const feedback = byId('feedback')
  const linked = byId('linked')
  if (doc.location.hash === '#credit=off') {
    byId('credit').remove()
    linked.checked = false
  }
  function refreshCode() {
    code.value = embedHtml(linked.checked)
    code.scrollTop = 0
    feedback.textContent = 'One page request. No tracking or audio access.'
  }
  linked.onchange = refreshCode
  byId('embed').onclick = () => {
    dialog.showModal()
    copy.focus()
    refreshCode()
  }
  byId('close').onclick = () => dialog.close()
  function selectCode() {
    code.focus()
    code.select()
    feedback.textContent = 'Press Ctrl/Cmd+C, or touch and hold to copy.'
  }
  if (doc.defaultView !== doc.defaultView.top) {
    // The frame deliberately has no clipboard permission.
    copy.textContent = 'Select HTML'
    copy.onclick = selectCode
  } else {
    copy.onclick = async () => {
      const html = code.value
      try {
        await navigator.clipboard.writeText(html)
        if (code.value === html) feedback.textContent = 'Copied. Paste into a Custom HTML block.'
      } catch {
        selectCode()
      }
    }
  }
}

if (typeof document !== 'undefined') mountWidget(document)
