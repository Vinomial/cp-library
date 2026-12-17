#pragma once

#include <cassert>
#include <numeric>
#include <utility>
#include <vector>

namespace union_find_lib
{
    class UnionFind
    {
    public:
        // n要素のUnion-Findを作る（0-indexed）
        UnionFind() = default;
        explicit UnionFind(int n) : n_(n), count_(n)
        {
            assert(0 <= n);
            parent_or_size_.assign(n, -1);
            next_.resize(n);
            std::iota(next_.begin(), next_.end(), 0);
        }

        // xの根（代表）を返す（経路圧縮あり）
        int find(int x)
        {
            assert(0 <= x && x < n_);
            if (parent_or_size_[x] < 0)
                return x;
            return parent_or_size_[x] = find(parent_or_size_[x]);
        }

        // aとbが同じ集合か
        bool same(int a, int b)
        {
            return find(a) == find(b);
        }

        // aとbを併合する（既に同じならfalse）
        bool unite(int a, int b)
        {
            a = find(a);
            b = find(b);
            if (a == b)
                return false;
            // union by size (negative size)
            if (parent_or_size_[a] > parent_or_size_[b])
                std::swap(a, b);
            parent_or_size_[a] += parent_or_size_[b];
            parent_or_size_[b] = a;
            // 2つの循環リストを1つにつなぐ
            std::swap(next_[a], next_[b]);
            --count_;
            return true;
        }

        // xが属する集合のサイズ
        int size(int x)
        {
            return -parent_or_size_[find(x)];
        }

        // 連結成分の個数
        int count() const
        {
            return count_;
        }

        // xと同じ集合の要素一覧（xから始まる順、昇順ではない）
        std::vector<int> members(int x)
        {
            std::vector<int> res;
            res.reserve(size(x));
            int v = x;
            do
            {
                res.push_back(v);
                v = next_[v];
            } while (v != x);
            return res;
        }

        // 各連結成分の根（代表）を列挙する
        std::vector<int> roots()
        {
            std::vector<int> res;
            res.reserve(count_);
            for (int i = 0; i < n_; ++i)
            {
                if (find(i) == i)
                    res.push_back(i);
            }
            return res;
        }

        // 連結成分ごとの要素一覧を返す
        std::vector<std::vector<int>> groups()
        {
            std::vector<int> leader_buf(n_), group_size(n_);
            for (int i = 0; i < n_; ++i)
            {
                leader_buf[i] = find(i);
                ++group_size[leader_buf[i]];
            }

            std::vector<std::vector<int>> result(n_);
            for (int i = 0; i < n_; ++i)
            {
                result[i].reserve(group_size[i]);
            }
            for (int i = 0; i < n_; ++i)
            {
                result[leader_buf[i]].push_back(i);
            }

            std::vector<std::vector<int>> res;
            res.reserve(count_);
            for (int i = 0; i < n_; ++i)
            {
                if (!result[i].empty())
                    res.push_back(std::move(result[i]));
            }
            return res;
        }

    private:
        int n_ = 0;
        int count_ = 0;
        std::vector<int> parent_or_size_;
        std::vector<int> next_; // 同じ集合の要素を結ぶ循環リスト
    };
} // namespace union_find_lib
