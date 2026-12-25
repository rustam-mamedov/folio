# Inside an _order book_

> A matching engine keeps two sorted lists and one rule about who goes first. The hard part is doing it the same way every time.

Every exchange that trades continuously has an order book. It holds the orders that could not trade yet: buyers on one side, sellers on the other. Added up from the middle outwards, they draw the depth chart:

![Depth chart: bids step up to the left, asks step up to the right](images/depth.svg)

A new order either finds somebody to trade with or joins the queue and waits.

## The same book in numbers

The prices are for one instrument with a tick of 0.01. The best bid is 100.01, the best ask is 100.02, and the spread is a single tick.

| Side |      Price | Orders | Quantity | Total to here |
| ---- | ---------: | -----: | -------: | ------------: |
| Ask  |     100.06 |      3 |      800 |         2,200 |
| Ask  |     100.05 |      1 |      400 |         1,400 |
| Ask  |     100.03 |      1 |      500 |         1,000 |
| Ask  | **100.02** |      2 |      500 |           500 |
| Bid  | **100.01** |      1 |      250 |           250 |
| Bid  |     100.00 |      2 |      600 |           850 |
| Bid  |      99.98 |      3 |      900 |         1,750 |
| Bid  |      99.97 |      2 |      450 |         2,200 |

## Price first, then time

Most markets use **price-time priority**. A better price always goes first. At the same price, the order that arrived earlier goes first, so waiting has a value and jumping the queue costs at least one tick.

It is not the only rule in use. Some futures, SOFR futures at CME among them, share most of a price level _pro rata_: every resting order gets a part of the trade in proportion to its size.

## One order, step by step

Two sellers wait at 100.02: **A** with 300, then **B** with 200. Behind them, **C** offers 500 at 100.03. Now a buyer sends a limit order for 700 at 100.03.

| Step | Resting order | Trade        | Left to buy |
| ---: | ------------- | ------------ | ----------: |
|    1 | A, 300        | 300 @ 100.02 |         400 |
|    2 | B, 200        | 200 @ 100.02 |         200 |
|    3 | C, 500        | 200 @ 100.03 |           0 |

Three details are easy to get wrong:

1. The trade happens at the price of the **resting** order. The buyer was ready to pay 100.03 for everything and paid 100.0229 on average.
2. C is only partly filled. It keeps the remaining 300 _and its place in the queue_.
3. Had the buyer asked for 1,200, the last 200 would have found no seller at 100.03 or better. They would rest in the book as the new best bid.

## The core loop

Two containers are enough to express the rule. This is the buying side in TypeScript; selling is its mirror image.

```ts
/** The cheapest level comes last, so removing it moves nothing. */
type Asks = { price: number; orders: Map<number, Order> }[]

/** Fills an incoming buy order from the cheapest ask upwards. */
function matchBuy(asks: Asks, taker: Order): Trade[] {
  const trades: Trade[] = []
  while (taker.quantity > 0) {
    const level = asks.at(-1)
    if (!level || level.price > taker.price) break // Too expensive.
    // A Map keeps the order of insertion: the oldest order is first.
    for (const maker of level.orders.values()) {
      const quantity = Math.min(taker.quantity, maker.quantity)
      trades.push({ maker: maker.id, price: level.price, quantity })
      maker.quantity -= quantity
      taker.quantity -= quantity
      if (maker.quantity === 0) level.orders.delete(maker.id)
      if (taker.quantity === 0) break
    }
    if (level.orders.size === 0) asks.pop()
  }
  return trades
}
```

A `Map` alone would not do. It remembers the order of insertion, not the order of its keys, which is exactly right for a queue and useless for prices. So the levels live in a sorted array, and every level keeps its orders in a `Map`.

Prices are integers that count ticks, so 100.02 is `10002`. A `number` is exact for integers up to `Number.MAX_SAFE_INTEGER`, about nine quadrillion, but not for most decimal fractions. A matching engine compares prices for equality all day:

```ts
0.1 + 0.2 === 0.3 // false
```

## What each operation costs

Let _L_ be the number of price levels. It is usually far smaller than the number of orders.

| Operation              | Work                                        | Cost       |
| ---------------------- | ------------------------------------------- | ---------- |
| Add at a known price   | find the level, append to its queue         | `O(log L)` |
| Add at a new price     | insert a level into the array               | `O(L)`     |
| Match a resting order  | take the first order of the last level      | `O(1)`     |
| Cancel by order number | look up its level, delete it from the queue | `O(1)`     |

The second line looks worse than it is. Most activity is near the best price, and that is the end of the array, so few levels have to move. The last line needs one more `Map`, from order number to level, and a level that became empty still has to leave the array. The extra `Map` pays off, because in many markets most orders are cancelled rather than filled.

Matching has a catch in JavaScript. V8 leaves a gap where an entry was deleted from a `Map`, and every new iterator steps over the gaps at the front until the table is rebuilt. A long queue eaten by many small orders gets slow. A linked list has no such gaps, so engines often keep the queue in one and use the hash map only to find orders.

## Order types are rules about the remainder

| Type      | When it cannot trade in full at once                |
| --------- | --------------------------------------------------- |
| Limit     | the rest joins the book                             |
| `IOC`     | the rest is cancelled                               |
| `FOK`     | nothing trades at all                               |
| Post-only | rejected or repriced if it _would_ trade on arrival |

## The same input, the same book

Matching itself is usually single-threaded for each instrument. Orders pass through a sequencer that numbers them, and the engine applies them one at a time. If it reads no clock and rolls no dice, replaying the numbered input rebuilds the same book on a standby machine, which is how a failed engine is replaced.

One thread is rarely the limit. LMAX described a business logic processor that handled [six million orders per second](https://martinfowler.com/articles/lmax.html) on a single thread, on hardware from around 2010.

## Properties worth testing

Examples catch the mistakes you thought of. Properties, checked here with [fast-check](https://fast-check.dev), catch the others:

- [x] The book is never crossed: the best bid stays below the best ask.
- [x] Every trade takes the same quantity from both sides.
- [x] An order never trades at a price worse than its limit.
- [x] Replaying the input gives the same trades in the same order.
- [ ] Cancelling an order that was just filled changes nothing.

```ts
const anyOrder = fc.record({
  side: fc.constantFrom('buy', 'sell'),
  price: fc.integer({ min: 95, max: 105 }),
  quantity: fc.integer({ min: 1, max: 100 }),
})

test('the book is never crossed', async () => {
  await fc.assert(
    fc.property(fc.array(anyOrder), (orders) => {
      const book = new Book()
      for (const order of orders) {
        book.submit(order)
        assert.ok((book.bestBid ?? -Infinity) < (book.bestAsk ?? Infinity))
      }
    }),
  )
})
```

The narrow price range is deliberate. It makes random orders meet each other, so the test spends its time on trades instead of on a book that only grows.

## Further reading

- Larry Harris, _Trading and Exchanges: Market Microstructure for Practitioners_, Oxford University Press, 2003.
- Martin Fowler, [The LMAX Architecture](https://martinfowler.com/articles/lmax.html), 2011.
