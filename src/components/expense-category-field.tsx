"use client";

import { useState } from "react";

import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { expensesApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import type { ExpenseCategoryOption, ExpenseCreateBody } from "@/lib/types";

// The category of a new expense claim. An organisation with expense
// categories files every claim under one of them (the server refuses text
// that names none); one with none, or a server too old to list them, keeps
// typing the category as text.
export function useExpenseCategoryChoice() {
  const categories = useApiResource(() => expensesApi.categories());
  const [categoryId, setCategoryId] = useState("");
  const [text, setText] = useState("");
  const options: ExpenseCategoryOption[] = categories.data ?? [];
  const usesCategories = options.length > 0;
  return {
    loading: categories.loading,
    options,
    usesCategories,
    categoryId,
    setCategoryId,
    text,
    setText,
    ready: !categories.loading && (usesCategories ? Boolean(categoryId) : Boolean(text.trim())),
    body: (): Pick<ExpenseCreateBody, "accounting_category_id" | "category"> =>
      usesCategories ? { accounting_category_id: categoryId } : { category: text.trim() },
    reset: () => {
      setCategoryId("");
      setText("");
    },
  };
}

export type ExpenseCategoryChoice = ReturnType<typeof useExpenseCategoryChoice>;

export function ExpenseCategoryField({
  choice,
  id = "expense-category",
  placeholder = "e.g. Travel",
}: {
  choice: ExpenseCategoryChoice;
  id?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <Label htmlFor={id}>Category</Label>
      {choice.loading ? (
        <Input id={id} value="" readOnly disabled placeholder="Loading categories…" />
      ) : choice.usesCategories ? (
        <Select
          id={id}
          value={choice.categoryId}
          onChange={(event) => choice.setCategoryId(event.target.value)}
          required
        >
          <option value="">Select a category</option>
          {choice.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </Select>
      ) : (
        <Input
          id={id}
          value={choice.text}
          onChange={(event) => choice.setText(event.target.value)}
          placeholder={placeholder}
          required
          maxLength={120}
        />
      )}
    </div>
  );
}
