package com.spendwise.mapper;

import com.spendwise.dto.income.IncomeResponse;
import com.spendwise.entity.Income;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface IncomeMapper {
    IncomeResponse toResponse(Income income);
}
