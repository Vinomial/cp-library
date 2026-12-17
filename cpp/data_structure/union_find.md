---
title: UnionFind
documentation_of: ./union_find.hpp
---

## UnionFind
```C++
union_find_lib::UnionFind
```

### 使い方
```C++
#include "library/cpp/data_structure/union_find.hpp"

union_find_lib::UnionFind uf(n);
uf.unite(a, b);
if (uf.same(x, y)) { /* ... */ }
for (int v : uf.members(x)) { /* x と同じ成分の頂点 */ }
```

### 関数一覧

**コンストラクタ**
```C++
union_find_lib::UnionFind uf(int n)
```
0-indexed で n 要素の Union-Find を作成する。

以下、要素を引数に取る関数はすべて `0 <= x < n` を `assert` で確認する。

**find**
```C++
int uf.find(int x)
```
要素 x の根（代表）を返す。経路圧縮を行う。

**same**
```C++
bool uf.same(int a, int b)
```
a と b が同じ集合に属するかを返す。

**unite**
```C++
bool uf.unite(int a, int b)
```
a と b を併合する。すでに同じ集合なら false を返す。サイズの小さい木を大きい木にぶら下げる。

**size**
```C++
int uf.size(int x)
```
要素 x が属する集合のサイズを返す。

**count**
```C++
int uf.count()
```
連結成分の個数を返す。`unite` が成功するたびに 1 減るカウンタを持っているので $ O(1) $。

**members**
```C++
std::vector<int> uf.members(int x)
```
x と同じ集合に属する要素の一覧を返す（x 自身を含む）。
順番は x から始まる内部の循環リストの順で、**昇順ではない**。昇順が必要なら呼び出し側でソートする。

**roots**
```C++
std::vector<int> uf.roots()
```
各連結成分の根（代表）を列挙して返す。

**groups**
```C++
std::vector<std::vector<int>> uf.groups()
```
連結成分ごとの要素一覧を返す。

### 計算量

- `find` / `same` / `unite` / `size`: ほぼ $ O(\alpha(N)) $
- `count`: $ O(1) $
- `members(x)`: $ O(\alpha(N) + \lvert x \text{ の成分} \rvert) $
- `roots` / `groups`: 全体で $ O(N \alpha(N)) $

### 実装メモ: `members` の仕組み

各要素 v に `next_[v]` を持たせ、同じ集合の要素が 1 つの輪（循環リスト）になるようにしている。
初期状態は `next_[v] = v`（自分だけの輪）。`unite` で 2 つの集合を併合するとき、
それぞれの根 a, b について `next_[a]` と `next_[b]` を入れ替えると 2 つの輪が 1 つにつながる。
これにより `unite` のコストは $ O(1) $ しか増えず、`members(x)` は x から輪を一周するだけで済む。

検討したが見送った方法:

- **根ごとに `std::vector` を持ってマージテク**: `const std::vector<int>&` を返せてコピーが要らないが、
  `unite` が全体 $ O(N \log N) $ になりメモリも増える。列挙はどうせ $ O(\text{成分サイズ}) $ かかるので、
  循環リストで vector を作って返しても計算量は変わらない。
- **コールバック版 `for_each_member(x, f)`**: vector を作らない分わずかに速いが、
  範囲 for で書けず途中 break もしにくいので入れていない。

### Union-Find とは？

要素集合を「互いに素な集合（連結成分）」として管理するデータ構造。
以下の操作を高速に行える。

- 2 つの要素が同じ集合かどうかの判定
- 2 つの集合の併合

典型的な用途は、連結成分管理・最小全域木（Kruskal法）など。

