package com.spendwise.mapper;

import com.spendwise.dto.user.UserResponse;
import com.spendwise.entity.User;
import org.mapstruct.Mapper;

@Mapper(componentModel = "spring")
public interface UserMapper {
    UserResponse toResponse(User user);
}
