package com.spendwise.mapper;

import com.spendwise.dto.expense.ExpenseResponse;
import com.spendwise.entity.Expense;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring", uses = {CategoryMapper.class})
public interface ExpenseMapper {
    ExpenseResponse toResponse(Expense expense);
}
