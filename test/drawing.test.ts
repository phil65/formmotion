import { describe, expect, test } from 'bun:test'
import { expected, fixtures, made } from './fixtures.js'

describe.each(['drawings', 'sequence', 'waterfall'])('the files in fixtures/%s', (folder) => {
  test.each(fixtures(folder))('$name gives the same as before', async (fixture) => {
    const now = await made(fixture)
    const then = expected(fixture)
    expect(now.said).toBe(then.said)
    expect(now.svg === then.svg).toBe(true)
  })
})
