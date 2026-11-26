if (location.pathname.startsWith('/examples/6') || new URLSearchParams(location.search).get('example') === '6') {
  await import('./park/main')
} else if (location.pathname.startsWith('/claw') || new URLSearchParams(location.search).get('example') === '5') {
  await import('./claw-main')
} else {
  await import('./intersection/main')
}
